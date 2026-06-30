# Base con PyTorch + CUDA para correr YOLO en GPU.
# (torch y torchvision ya vienen incluidos; ultralytics los reutiliza
#  y no pisa la build con CUDA.)
FROM pytorch/pytorch:2.4.1-cuda12.1-cudnn9-runtime

# Dependencias de sistema para OpenCV / aiortc.
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 libglib2.0-0 ffmpeg libsm6 libxext6 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Precarga el peso YOLO26n en la imagen (primer arranque sin descargas).
RUN python -c "from ultralytics import YOLO; YOLO('yolo26n.pt')"

COPY . .

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
