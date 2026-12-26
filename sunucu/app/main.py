from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from .canli_siparis import router as canli_router
from .kimlik import Oturum, personel_gerekli, router as kimlik_router
from .modeller import Kategori, Kullanici
from .rezervasyon import masa_router, rezervasyon_router
from .semalar import KategoriCikti, KullaniciCikti
from .siparis import router as siparis_router
from .urun_yonetimi import router as urun_yonetimi_router
from .veritabani import Taban, motoru_getir


@asynccontextmanager
async def yasam_dongusu(_app: FastAPI):
    Taban.metadata.create_all(motoru_getir())
    yield


app = FastAPI(title="Fırın & Sofra API", lifespan=yasam_dongusu)
app.include_router(kimlik_router)
app.include_router(canli_router)
app.include_router(siparis_router)
app.include_router(masa_router)
app.include_router(rezervasyon_router)
app.include_router(urun_yonetimi_router)


@app.get("/menu", response_model=list[KategoriCikti], tags=["Menü"])
def menu(oturum: Oturum) -> list[Kategori]:
    sorgu = select(Kategori).options(selectinload(Kategori.urunler)).order_by(Kategori.sira, Kategori.id)
    return list(oturum.scalars(sorgu))


@app.get("/personel/ben", response_model=KullaniciCikti, tags=["Kimlik"])
def personel_ben(kullanici: Annotated[Kullanici, Depends(personel_gerekli)]) -> Kullanici:
    return kullanici
