# VIGÍA — Vigilancia con detección de personas en tiempo real

Sistema de monitoreo que detecta personas con **YOLO26**, las sigue con un
**track_id**, transmite el video anotado en vivo y guarda una captura + envía
una alerta a **WhatsApp** por cada persona nueva. Todo se controla desde **un
único dashboard**: el video, las capturas y la vinculación de WhatsApp (con su
código QR). Sin paneles externos, sin la consola de Evolution, sin comandos.

> Detección y seguimiento, **sin reconocimiento facial ni nombres**. El
> `track_id` es temporal: si una persona sale y vuelve a entrar, recibe un id
> nuevo.

---

## Arquitectura (compacta: 1 backend + 1 frontend)

```
                        ┌──────────────────────────┐
                        │        DASHBOARD          │   ← lo único que abres
                        │     (React, puerto 5173)  │
                        └────────────┬──────────────┘
                  WebRTC video │ WebSocket │ REST (capturas, WhatsApp, ajustes)
                        ┌────────────┴──────────────┐
                        │         BACKEND            │
                        │   (FastAPI, puerto 8000)   │
                        │                            │
                        │  • Cámara + YOLO26 (GPU)   │  hilo de visión
                        │  • Tracking + WebRTC       │
                        │  • Capturas a disco        │
                        │  • Proxy de WhatsApp       │
                        └───────┬───────────┬────────┘
                                │           │
                         Postgres      Evolution API
                       (datos app +    (WhatsApp; lo maneja
                        Evolution)      el backend por ti)
```

Solo hay **dos servicios tuyos**: el backend y el frontend. Postgres y
Evolution corren como infraestructura; nunca los tocas directamente. Las
capturas se guardan en disco y las sirve el propio backend (no se usa MinIO).

---

## Requisitos

- Docker y Docker Compose.
- **GPU NVIDIA + [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html)**
  instalado en el host (para que el contenedor use la GPU).
- Una cámara: webcam local (Linux) o una cámara IP con URL RTSP.

---

## Puesta en marcha

1. Copia las variables de entorno y edítalas:
   ```bash
   cp .env.example .env
   ```
   En `.env`:
   - `VIDEO_SOURCE` → `0` para webcam local, o la URL RTSP de tu cámara IP.
   - `DEVICE` → `0` para usar la GPU (déjalo así). Usa `cpu` si no tienes GPU.
   - `EVOLUTION_APIKEY` → inventa una clave larga cualquiera.

2. Levanta todo:
   ```bash
   docker compose up --build
   ```

3. Abre el **dashboard**: <http://localhost:5173>
   (o `http://IP-DE-LA-PC:5173` desde otro equipo de la red).

La primera vez tarda un poco más mientras se construyen las imágenes. El peso
de YOLO26 ya viene incluido en la imagen, así que el backend no descarga nada
al arrancar.

---

## Cómo se usa (todo en el dashboard)

- **Monitor** — video en vivo con las cajas y el `#id` de cada persona, más un
  panel lateral de quién está en cuadro en tiempo real.
- **Capturas** — galería de cada persona detectada, con foto; clic para ampliar
  y opción de borrar.
- **WhatsApp** — botón **“Vincular dispositivo”** que muestra el **código QR**
  dentro del dashboard. Lo escaneas con WhatsApp (Dispositivos vinculados) y el
  estado pasa a *Conectado*. Ahí mismo configuras el número de destino y
  enciendes/apagas las alertas.
- **Estadísticas** — totales, últimas 24 h, alertas enviadas y un gráfico por
  hora.

No hay que usar la consola de Evolution ni ningún comando: el backend habla con
Evolution por debajo y te expone todo en la interfaz.

---

## Cámara: webcam local vs cámara IP

- **Cámara IP (recomendado, funciona en cualquier SO):** pon la URL RTSP en
  `VIDEO_SOURCE`, por ejemplo `rtsp://usuario:clave@192.168.1.50:554/stream1`.
- **Webcam local (solo Linux):** pon `VIDEO_SOURCE=0` y **descomenta** en
  `docker-compose.yml`, dentro del servicio `backend`, las líneas:
  ```yaml
  devices:
    - "/dev/video0:/dev/video0"
  ```
  En Windows/Mac el acceso directo a la webcam desde Docker no está soportado;
  usa una cámara IP (RTSP).

La cámara se reconecta sola: si se cae la señal, el backend reintenta y el
dashboard lo muestra como “Sin señal” hasta que vuelve.

---

## GPU

El `backend` usa una imagen con CUDA y en `docker-compose.yml` reserva la GPU:

```yaml
deploy:
  resources:
    reservations:
      devices:
        - driver: nvidia
          count: all
          capabilities: [gpu]
```

Si **no** tuvieras GPU: pon `DEVICE=cpu` en `.env` y **comenta** ese bloque
`deploy:` del servicio `backend`.

---

## Notas

- **Anti-spam de alertas:** una misma persona (mismo `track_id`) no vuelve a
  generar captura/alerta durante `ALERT_COOLDOWN` (300 s por defecto).
- **WhatsApp no oficial:** Evolution usa WhatsApp Web vía Baileys. Para reducir
  riesgo de bloqueo, usa un número dedicado.
- **Sobre Evolution y la base de datos:** algunas versiones de la imagen de
  Evolution ignoran variables de entorno externas (issue conocido del
  proyecto). Si el contenedor `evolution-api` no levanta por error de conexión
  a Postgres, revisa los logs con `docker compose logs evolution-api`.

## Stack

Backend: FastAPI · Ultralytics YOLO26 · OpenCV · aiortc (WebRTC) · SQLAlchemy ·
Postgres. Frontend: React + Vite + Tailwind + Recharts, servido con nginx.
WhatsApp: Evolution API. Orquestación: Docker Compose.
