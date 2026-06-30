from datetime import datetime

from sqlalchemy import Column, Integer, String, DateTime, Boolean, Float
from db import Base, SessionLocal


class Event(Base):
    """Una captura: persona detectada por primera vez (o tras el cooldown)."""
    __tablename__ = "events"

    id = Column(Integer, primary_key=True)
    track_id = Column(Integer, index=True)
    camera = Column(String, default="cam1")
    confidence = Column(Float, default=0.0)
    filename = Column(String, default="")        # archivo en /app/captures
    alerted = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.now, index=True)


class Setting(Base):
    """Configuración única, editable desde el dashboard."""
    __tablename__ = "settings"

    id = Column(Integer, primary_key=True)        # siempre 1
    whatsapp_number = Column(String, default="")  # destino de alertas
    alerts_enabled = Column(Boolean, default=True)


def get_settings(db) -> Setting:
    s = db.get(Setting, 1)
    if not s:
        s = Setting(id=1, whatsapp_number="", alerts_enabled=True)
        db.add(s)
        db.commit()
        db.refresh(s)
    return s


def read_settings_snapshot():
    """Lee la config en un dict (para usar fuera de un request)."""
    db = SessionLocal()
    try:
        s = get_settings(db)
        return {"whatsapp_number": s.whatsapp_number, "alerts_enabled": s.alerts_enabled}
    finally:
        db.close()
