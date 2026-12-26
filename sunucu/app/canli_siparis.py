import asyncio
from time import time

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from .kimlik import kullaniciyi_dogrula
from .modeller import Rol
from .veritabani import motoru_getir

router = APIRouter()
# Tek Uvicorn işçisi. Her sekme için bir sinyal, art arda gelen bildirimleri birleştirir.
dinleyiciler: dict[asyncio.Event, tuple[int, Rol]] = {}


async def siparis_degisti(sahip_id: int) -> None:
    for sinyal, (kullanici_id, rol) in dinleyiciler.items():
        if rol == Rol.PERSONEL or kullanici_id == sahip_id:
            sinyal.set()


def baglantiyi_dogrula(token: str) -> tuple[int, Rol, int]:
    # Uzun süre açık kalan bağlantı veritabanı oturumunu tutmasın.
    with Session(motoru_getir()) as oturum:
        kullanici, bitis = kullaniciyi_dogrula(token, oturum)
        return kullanici.id, kullanici.rol, bitis


@router.websocket("/siparisler/canli")
async def canli_siparisler(ws: WebSocket) -> None:
    await ws.accept()
    try:
        # Token URL'ye ve erişim günlüklerine yazılmaz.
        mesaj = await asyncio.wait_for(ws.receive(), timeout=5)
        if mesaj["type"] == "websocket.disconnect":
            return
        token = mesaj.get("text", "")
        kullanici_id, rol, bitis = await run_in_threadpool(baglantiyi_dogrula, token)
    except (TimeoutError, HTTPException):
        await ws.close(code=4401)
        return

    sinyal = asyncio.Event()
    dinleyiciler[sinyal] = (kullanici_id, rol)
    kapanis = asyncio.create_task(ws.receive())
    try:
        async with asyncio.timeout(max(0, bitis - time())):
            await ws.send_text("baglandi")
            while True:
                degisiklik = asyncio.create_task(sinyal.wait())
                try:
                    await asyncio.wait([kapanis, degisiklik], return_when=asyncio.FIRST_COMPLETED)
                finally:
                    degisiklik.cancel()
                if kapanis.done():
                    mesaj = kapanis.result()
                    if mesaj["type"] != "websocket.disconnect":
                        await ws.close(code=1008)
                    return
                sinyal.clear()
                await ws.send_text("yenile")
    except TimeoutError:
        await ws.close(code=4401)
    except WebSocketDisconnect:
        pass
    finally:
        dinleyiciler.pop(sinyal, None)
        kapanis.cancel()
