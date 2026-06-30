import os
import time

from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker, declarative_base

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2://vigia:vigia@postgres:5432/vigia",
)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()


def init_db(retries: int = 20, delay: float = 2.0):
    """Crea las tablas, esperando a que Postgres esté listo."""
    from models import Event, Setting  # noqa: F401
    last = None
    for _ in range(retries):
        try:
            Base.metadata.create_all(bind=engine)
            return
        except OperationalError as e:
            last = e
            time.sleep(delay)
    raise last


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
