from collections.abc import Iterator
from functools import lru_cache
from typing import Annotated

from fastapi import Depends

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session

from .ayarlar import ayarlari_getir


class Taban(DeclarativeBase):
    pass


@lru_cache
def motoru_getir() -> Engine:
    motor = create_engine(
        ayarlari_getir().database_url,
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(motor, "connect")
    def yabanci_anahtarlari_ac(dbapi_connection, _connection_record):
        dbapi_connection.execute("PRAGMA foreign_keys = ON")

    return motor


def oturum_getir() -> Iterator[Session]:
    with Session(motoru_getir()) as oturum:
        yield oturum

def yazma_oturumu() -> Iterator[Session]:
    # Okumadan önce SQLite yazma kilidini alarak eşzamanlı değişiklikleri sıralarız.
    with Session(motoru_getir(), expire_on_commit=False) as oturum:
        oturum.connection().exec_driver_sql("BEGIN IMMEDIATE")
        yield oturum


YazmaOturumu = Annotated[Session, Depends(yazma_oturumu)]
