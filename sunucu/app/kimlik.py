from datetime import datetime, timedelta, timezone
from typing import Annotated

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .ayarlar import ayarlari_getir
from .modeller import Kullanici, Rol
from .semalar import KayitGirdi, KullaniciCikti, TokenCikti
from .veritabani import oturum_getir

router = APIRouter(prefix="/auth", tags=["Kimlik"])
Oturum = Annotated[Session, Depends(oturum_getir)]
oauth2 = OAuth2PasswordBearer(tokenUrl="auth/token")
ALGORITMA = "HS256"
ORNEK_OZET = bcrypt.hashpw(b"gecersiz-ornek", bcrypt.gensalt())


def sifreyi_ozetle(sifre: str) -> str:
    return bcrypt.hashpw(sifre.encode("utf-8"), bcrypt.gensalt()).decode("ascii")


def kimlik_hatasi(mesaj: str) -> HTTPException:
    return HTTPException(401, mesaj, headers={"WWW-Authenticate": "Bearer"})


def kullaniciyi_dogrula(token: str, oturum: Session) -> tuple[Kullanici, int]:
    try:
        veri = jwt.decode(
            token, ayarlari_getir().secret_key, algorithms=[ALGORITMA],
            options={"require": ["sub", "exp"]},
        )
        kullanici_id = int(veri["sub"])
        bitis = int(veri["exp"])
    except (jwt.InvalidTokenError, ValueError, TypeError, OverflowError) as hata:
        raise kimlik_hatasi("Oturum geçersiz veya süresi dolmuş.") from hata

    kullanici = oturum.get(Kullanici, kullanici_id)
    if kullanici is None:
        raise kimlik_hatasi("Kullanıcı bulunamadı.")
    return kullanici, bitis


def mevcut_kullanici(
    token: Annotated[str, Depends(oauth2)], oturum: Oturum,
) -> Kullanici:
    kullanici, _ = kullaniciyi_dogrula(token, oturum)
    return kullanici


MevcutKullanici = Annotated[Kullanici, Depends(mevcut_kullanici)]


def personel_gerekli(kullanici: MevcutKullanici) -> Kullanici:
    if kullanici.rol != Rol.PERSONEL:
        raise HTTPException(403, "Bu sayfa yalnızca personel içindir.")
    return kullanici


def musteri_gerekli(kullanici: MevcutKullanici) -> Kullanici:
    if kullanici.rol != Rol.MUSTERI:
        raise HTTPException(403, "Bu işlem yalnızca müşteriler içindir.")
    return kullanici


Musteri = Annotated[Kullanici, Depends(musteri_gerekli)]
Personel = Annotated[Kullanici, Depends(personel_gerekli)]


@router.post("/kayit", status_code=201, response_model=KullaniciCikti)
def kayit(veri: KayitGirdi, oturum: Oturum) -> Kullanici:
    kullanici = Kullanici(
        kullanici_adi=veri.kullanici_adi,
        sifre_ozeti=sifreyi_ozetle(veri.sifre),
        rol=Rol.MUSTERI,
    )
    oturum.add(kullanici)
    try:
        oturum.commit()
    except IntegrityError as hata:
        oturum.rollback()
        raise HTTPException(409, "Bu kullanıcı adı zaten kayıtlı.") from hata
    return kullanici


@router.post("/token", response_model=TokenCikti, response_model_by_alias=True)
def giris(
    form: Annotated[OAuth2PasswordRequestForm, Depends()], oturum: Oturum,
) -> TokenCikti:
    kullanici = oturum.scalar(select(Kullanici).where(Kullanici.kullanici_adi == form.username))
    sifre = form.password.encode("utf-8")
    ozet = kullanici.sifre_ozeti.encode("ascii") if kullanici else ORNEK_OZET
    if len(sifre) > 72 or not bcrypt.checkpw(sifre, ozet) or kullanici is None:
        raise kimlik_hatasi("Kullanıcı adı veya şifre hatalı.")

    ayarlar = ayarlari_getir()
    bitis = datetime.now(timezone.utc) + timedelta(minutes=ayarlar.token_dakika)
    token = jwt.encode({"sub": str(kullanici.id), "exp": bitis}, ayarlar.secret_key, algorithm=ALGORITMA)
    return TokenCikti(access_token=token)


@router.get("/ben", response_model=KullaniciCikti)
def ben(kullanici: MevcutKullanici) -> Kullanici:
    return kullanici
