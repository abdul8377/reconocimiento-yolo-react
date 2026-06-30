"""
Backend único de VIGÍA.

Reúne en un solo proceso:
  - Visión (hilo CameraWorker) + transmisión MJPEG del video anotado.
  - WebSocket que difunde las personas en cuadro en tiempo real.
  - Persistencia de capturas (disco + Postgres) y disparo de alertas.
  - Proxy completo de WhatsApp (Evolution): conectar, QR, estado, envío.
  - Configuración editable desde el dashboard.

El frontend habla solo con este backend. No hay servicios intermedios que el
usuario deba tocar.
"""
import os
import json
import time
import asyncio
from pathlib import Path
from datetime import datetime, timedelta

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session
import cv2

import db as database
from db import get_db, SessionLocal
from models import Event, Setting, get_settings, read_settings_snapshot
from camera import worker
import whatsapp

CAPTURES_DIR = Path(os.getenv("CAPTURES_DIR", "/app/captures"))
CAPTURES_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="VIGÍA")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # nginx hace proxy en prod; en dev permite cualquier IP de la LAN
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/captures", StaticFiles(directory=str(CAPTURES_DIR)), name="captures")

_ws_clients: set[WebSocket] = set()


# ===========================================================================
# Esquemas
# ===========================================================================


class SettingsIn(BaseModel):
    whatsapp_number: str = ""
    alerts_enabled: bool = True


# ===========================================================================
# Sistema / estado
# ===========================================================================
@app.get("/api/status")
async def status():
    wa_state = await whatsapp.connection_state()
    return {**worker.status(), "whatsapp_state": wa_state}


# ===========================================================================
# MJPEG streaming (video en vivo)
# ===========================================================================
def _mjpeg_generator():
    """Genera frames JPEG como multipart stream (~15 fps)."""
    while True:
        frame = worker.get_frame()
        ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
        if not ok:
            continue
        yield (b"--frame\r\n"
               b"Content-Type: image/jpeg\r\n\r\n" + buf.tobytes() + b"\r\n")
        time.sleep(0.066)  # ~15 fps


@app.get("/api/video_feed")
def video_feed():
    return StreamingResponse(
        _mjpeg_generator(),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


# ===========================================================================
# WebSocket (detecciones en vivo)
# ===========================================================================
@app.websocket("/ws/detections")
async def ws_detections(ws: WebSocket):
    await ws.accept()
    _ws_clients.add(ws)
    try:
        while True:
            await ws.receive_text()  # mantiene viva la conexión
    except WebSocketDisconnect:
        pass
    finally:
        _ws_clients.discard(ws)


async def broadcaster():
    """Cada 250 ms envía a todos los clientes las personas en cuadro."""
    while True:
        await asyncio.sleep(0.25)
        if not _ws_clients:
            continue
        payload = json.dumps({"tracks": worker.snapshot_tracks()})
        dead = []
        for ws in list(_ws_clients):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            _ws_clients.discard(ws)


# ===========================================================================
# Capturas (consumidor de la cola del worker)
# ===========================================================================
async def capture_consumer():
    while True:
        item = await asyncio.to_thread(worker.capture_queue.get)
        try:
            filename = f"{item['track_id']}_{int(item['ts'])}.jpg"
            (CAPTURES_DIR / filename).write_bytes(item["jpg"])

            cfg = await asyncio.to_thread(read_settings_snapshot)
            alerts_on = cfg["alerts_enabled"]
            number = cfg["whatsapp_number"]

            sent = False
            if alerts_on and number:
                texto = (f"Persona detectada #{item['track_id']} en "
                         f"{item['cam']} a las {datetime.now():%H:%M:%S}")
                sent = await whatsapp.send_alert(number, texto, item["jpg"])

            await asyncio.to_thread(_save_event, item, filename, sent)
        except Exception as e:
            print(f"[capture] error: {e}", flush=True)


def _save_event(item, filename, alerted):
    db = SessionLocal()
    try:
        db.add(Event(track_id=item["track_id"], camera=item["cam"],
                     confidence=item["conf"], filename=filename, alerted=alerted))
        db.commit()
    finally:
        db.close()


# ===========================================================================
# Capturas / eventos (REST)
# ===========================================================================
@app.get("/api/events")
def list_events(limit: int = 60, db: Session = Depends(get_db)):
    rows = db.query(Event).order_by(Event.created_at.desc()).limit(limit).all()
    return [{"id": e.id, "track_id": e.track_id, "camera": e.camera,
             "confidence": e.confidence, "alerted": e.alerted,
             "image": f"/captures/{e.filename}" if e.filename else None,
             "created_at": e.created_at.isoformat()} for e in rows]


@app.delete("/api/events/{event_id}")
def delete_event(event_id: int, db: Session = Depends(get_db)):
    e = db.get(Event, event_id)
    if not e:
        raise HTTPException(404, "No existe esa captura")
    if e.filename:
        (CAPTURES_DIR / e.filename).unlink(missing_ok=True)
    db.delete(e)
    db.commit()
    return {"ok": True}


@app.get("/api/stats")
def stats(db: Session = Depends(get_db)):
    total = db.query(func.count(Event.id)).scalar()
    since = datetime.now() - timedelta(hours=24)
    last24 = db.query(func.count(Event.id)).filter(Event.created_at >= since).scalar()
    alerts = db.query(func.count(Event.id)).filter(Event.alerted == True).scalar()

    rows = (db.query(func.date_trunc("hour", Event.created_at).label("h"),
                     func.count(Event.id))
              .filter(Event.created_at >= datetime.now() - timedelta(hours=12))
              .group_by("h").order_by("h").all())
    by_hour = [{"hour": h.strftime("%H:00"), "count": c} for h, c in rows]

    return {"total_events": total, "last_24h": last24,
            "alerts_sent": alerts, "by_hour": by_hour}


# ===========================================================================
# Configuración (REST)
# ===========================================================================
@app.get("/api/settings")
def get_cfg(db: Session = Depends(get_db)):
    s = get_settings(db)
    return {"whatsapp_number": s.whatsapp_number, "alerts_enabled": s.alerts_enabled}


@app.post("/api/settings")
def set_cfg(body: SettingsIn, db: Session = Depends(get_db)):
    s = get_settings(db)
    s.whatsapp_number = body.whatsapp_number.strip()
    s.alerts_enabled = body.alerts_enabled
    db.commit()
    return {"whatsapp_number": s.whatsapp_number, "alerts_enabled": s.alerts_enabled}


# ===========================================================================
# WhatsApp (REST) — todo el manejo desde el dashboard
# ===========================================================================
@app.post("/api/whatsapp/connect")
async def wa_connect():
    return await whatsapp.connect()


@app.get("/api/whatsapp/status")
async def wa_status():
    return {"state": await whatsapp.connection_state()}


@app.post("/api/whatsapp/disconnect")
async def wa_disconnect():
    await whatsapp.logout()
    return {"state": "close"}


# ===========================================================================
# Ciclo de vida
# ===========================================================================
@app.on_event("startup")
async def _startup():
    database.init_db()
    worker.start()
    asyncio.create_task(broadcaster())
    asyncio.create_task(capture_consumer())


@app.on_event("shutdown")
async def _shutdown():
    worker.stop()


@app.get("/health")
def health():
    return {"status": "ok"}
