"""
Worker de visión (corre en un hilo aparte del servidor web).

- Abre la fuente de video (webcam o RTSP) con reconexión automática.
- Corre YOLO26 en GPU (o CPU) en modo tracking, solo personas.
- Dibuja las cajas con su track_id sobre el frame que se transmite por WebRTC.
- Mantiene el estado de los tracks vivos en memoria (lo lee el WebSocket).
- Encola una captura (JPEG + datos) cada vez que aparece una persona nueva,
  para que el servidor la guarde y dispare la alerta de WhatsApp.

Todo es in-process: no hay broker externo entre visión y el servidor.
"""
import os
import time
import queue
import threading

import cv2
import numpy as np
from ultralytics import YOLO

MODEL_PATH = os.getenv("MODEL_PATH", "yolo26n.pt")
VIDEO_SOURCE = os.getenv("VIDEO_SOURCE", "0")
CAMERA_ID = os.getenv("CAMERA_ID", "cam1")
CONF = float(os.getenv("CONF", "0.4"))
DEVICE = os.getenv("DEVICE", "0")            # "0" = primera GPU, "cpu" = CPU
ALERT_COOLDOWN = int(os.getenv("ALERT_COOLDOWN", "300"))  # s sin re-capturar el mismo track

# Si VIDEO_SOURCE es un número -> índice de webcam; si no, URL (RTSP/HTTP).
SOURCE = int(VIDEO_SOURCE) if str(VIDEO_SOURCE).isdigit() else VIDEO_SOURCE

# Colores BGR
BOX_COLOR = (190, 200, 90)   # teal
TXT_COLOR = (15, 20, 25)


def _placeholder(text):
    img = np.full((480, 854, 3), 18, dtype=np.uint8)
    cv2.putText(img, text, (40, 240), cv2.FONT_HERSHEY_SIMPLEX, 0.8,
                (130, 130, 130), 2, cv2.LINE_AA)
    return img


class CameraWorker:
    def __init__(self):
        self.latest_frame = _placeholder("Iniciando camara...")
        self.frame_lock = threading.Lock()

        self.live_tracks = {}                 # track_id -> {box, conf, cam, last}
        self.tracks_lock = threading.Lock()

        self.capture_queue = queue.Queue(maxsize=200)
        self._seen = {}                       # track_id -> ts del ultimo aviso

        self.running = True
        self.camera_ok = False
        self.fps = 0.0
        self.model = None

    def start(self):
        threading.Thread(target=self._run, daemon=True).start()

    def stop(self):
        self.running = False

    # -- estado para el endpoint /api/status -------------------------------
    def status(self):
        with self.tracks_lock:
            active = len(self.live_tracks)
        return {
            "camera_ok": self.camera_ok,
            "fps": round(self.fps, 1),
            "active_tracks": active,
            "source": str(SOURCE),
            "camera_id": CAMERA_ID,
            "device": DEVICE,
        }

    def get_frame(self):
        with self.frame_lock:
            return self.latest_frame

    def snapshot_tracks(self, ttl=2.0):
        """Tracks vistos en los últimos `ttl` segundos (para el WebSocket)."""
        now = time.time()
        with self.tracks_lock:
            fresh = {k: v for k, v in self.live_tracks.items() if now - v["last"] <= ttl}
            self.live_tracks = fresh
            return [dict(v) for v in fresh.values()]

    # -- bucle principal ---------------------------------------------------
    def _open(self):
        cap = cv2.VideoCapture(SOURCE)
        try:
            cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)  # baja latencia en RTSP
        except Exception:
            pass
        return cap

    def _run(self):
        print(f"[camera] cargando modelo {MODEL_PATH} en device={DEVICE}", flush=True)
        self.model = YOLO(MODEL_PATH)
        cap = self._open()
        t_prev = time.time()

        while self.running:
            ok, frame = (cap.read() if cap is not None else (False, None))
            if not ok or frame is None:
                self.camera_ok = False
                with self.frame_lock:
                    self.latest_frame = _placeholder("Sin senal de camara - reintentando")
                if cap is not None:
                    cap.release()
                time.sleep(2.0)
                cap = self._open()
                continue

            self.camera_ok = True
            clean = frame.copy()
            now = time.time()

            results = self.model.track(
                frame, persist=True, classes=[0], conf=CONF,
                tracker="bytetrack.yaml", device=DEVICE, verbose=False,
            )
            res = results[0]

            if res.boxes is not None and res.boxes.id is not None:
                ids = res.boxes.id.int().tolist()
                boxes = res.boxes.xyxy.int().tolist()
                confs = res.boxes.conf.tolist()

                for tid, (x1, y1, x2, y2), conf in zip(ids, boxes, confs):
                    label = f"Persona #{tid}"
                    cv2.rectangle(frame, (x1, y1), (x2, y2), BOX_COLOR, 2)
                    cv2.rectangle(frame, (x1, y1 - 22), (x1 + 9 * len(label) + 8, y1), BOX_COLOR, -1)
                    cv2.putText(frame, label, (x1 + 4, y1 - 6),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.5, TXT_COLOR, 1, cv2.LINE_AA)

                    with self.tracks_lock:
                        self.live_tracks[tid] = {
                            "track_id": tid, "box": [x1, y1, x2, y2],
                            "conf": round(float(conf), 3), "cam": CAMERA_ID, "last": now,
                        }

                    # ¿Persona nueva? (primera vez o pasó el cooldown)
                    if now - self._seen.get(tid, 0.0) > ALERT_COOLDOWN:
                        self._seen[tid] = now
                        self._enqueue_capture(clean, tid, x1, y1, x2, y2, conf, now)

            # Pierde de vista tracks que ya no aparecen
            self._prune_seen(now)

            # FPS suavizado + reloj
            dt = now - t_prev
            t_prev = now
            if dt > 0:
                self.fps = 0.9 * self.fps + 0.1 * (1.0 / dt)
            cv2.putText(frame, time.strftime("%Y-%m-%d %H:%M:%S"), (10, 26),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.6, (210, 210, 210), 1, cv2.LINE_AA)

            with self.frame_lock:
                self.latest_frame = frame

    def _enqueue_capture(self, clean, tid, x1, y1, x2, y2, conf, ts):
        crop = clean[max(0, y1):y2, max(0, x1):x2]
        if crop.size == 0:
            return
        ok, buf = cv2.imencode(".jpg", crop, [cv2.IMWRITE_JPEG_QUALITY, 85])
        if not ok:
            return
        item = {"track_id": tid, "cam": CAMERA_ID, "conf": round(float(conf), 3),
                "ts": ts, "jpg": buf.tobytes()}
        try:
            self.capture_queue.put_nowait(item)
        except queue.Full:
            pass

    def _prune_seen(self, now):
        if len(self._seen) > 500:
            self._seen = {k: v for k, v in self._seen.items() if now - v < ALERT_COOLDOWN}


# Singleton compartido por el resto del backend.
worker = CameraWorker()
