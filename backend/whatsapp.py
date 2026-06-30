"""
Proxy de Evolution API. Todo el manejo de WhatsApp se hace desde el dashboard
a través de estas funciones; el usuario nunca toca la interfaz de Evolution.

Endpoints de Evolution v2 usados:
  POST /instance/create                 crea la instancia
  GET  /instance/fetchInstances         lista instancias (para ver si existe)
  GET  /instance/connect/{instance}     devuelve el QR para escanear
  GET  /instance/connectionState/{i}    estado: open / connecting / close
  POST /message/sendText/{instance}     enviar texto
  POST /message/sendMedia/{instance}    enviar imagen + caption
"""
import os
import base64
import httpx

EVOLUTION_URL = os.getenv("EVOLUTION_URL", "http://evolution-api:8080")
INSTANCE = os.getenv("EVOLUTION_INSTANCE", "vigia")
APIKEY = os.getenv("EVOLUTION_APIKEY", "")

_headers = {"apikey": APIKEY, "Content-Type": "application/json"}


def _client():
    return httpx.AsyncClient(base_url=EVOLUTION_URL, headers=_headers, timeout=20)


async def instance_exists() -> bool:
    async with _client() as c:
        try:
            r = await c.get("/instance/fetchInstances", params={"instanceName": INSTANCE})
            if r.status_code != 200:
                return False
            data = r.json()
            items = data if isinstance(data, list) else data.get("instances", [])
            for it in items:
                name = it.get("name") or it.get("instanceName") or \
                       it.get("instance", {}).get("instanceName")
                if name == INSTANCE:
                    return True
            return False
        except Exception:
            return False


async def ensure_instance():
    if await instance_exists():
        return
    async with _client() as c:
        await c.post("/instance/create", json={
            "instanceName": INSTANCE,
            "qrcode": True,
            "integration": "WHATSAPP-BAILEYS",
        })


def _extract_qr(payload: dict) -> str | None:
    """Saca el QR en base64 de las distintas formas en que Evolution lo devuelve."""
    if not isinstance(payload, dict):
        return None
    if payload.get("base64"):
        return payload["base64"]
    qr = payload.get("qrcode") or payload.get("qr") or {}
    if isinstance(qr, dict):
        return qr.get("base64") or qr.get("code")
    return None


async def connect() -> dict:
    """Asegura la instancia y devuelve {state, qr}. qr es un data:image/png;base64."""
    await ensure_instance()
    state = await connection_state()
    if state == "open":
        return {"state": "open", "qr": None}

    async with _client() as c:
        r = await c.get(f"/instance/connect/{INSTANCE}")
        payload = r.json() if r.status_code == 200 else {}
    return {"state": state, "qr": _extract_qr(payload)}


async def connection_state() -> str:
    async with _client() as c:
        try:
            r = await c.get(f"/instance/connectionState/{INSTANCE}")
            if r.status_code != 200:
                return "close"
            data = r.json()
            return data.get("instance", {}).get("state", "close")
        except Exception:
            return "close"


async def logout():
    async with _client() as c:
        try:
            await c.delete(f"/instance/logout/{INSTANCE}")
        except Exception:
            pass


async def send_alert(number: str, text: str, image_bytes: bytes | None = None):
    """Envía la alerta. Con imagen usa sendMedia; sin imagen, sendText."""
    if not (APIKEY and number):
        print("[whatsapp] sin apikey o numero destino; alerta omitida", flush=True)
        return False
    async with _client() as c:
        try:
            if image_bytes:
                r = await c.post(f"/message/sendMedia/{INSTANCE}", json={
                    "number": number, "mediatype": "image", "mimetype": "image/jpeg",
                    "caption": text, "fileName": "captura.jpg",
                    "media": base64.b64encode(image_bytes).decode(),
                })
            else:
                r = await c.post(f"/message/sendText/{INSTANCE}", json={
                    "number": number, "text": text,
                })
            r.raise_for_status()
            return True
        except Exception as e:
            print(f"[whatsapp] error enviando alerta: {e}", flush=True)
            return False
