from datetime import date, datetime, time, timedelta, timezone
from enum import StrEnum
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import ConfigDict, Field, StringConstraints, model_validator
from sqlalchemy import CheckConstraint, Date, Enum, ForeignKey, Index, exists, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, joinedload, mapped_column, relationship

from .kimlik import Musteri, Oturum, Personel
from .modeller import Kullanici
from .semalar import ApiModel
from .veritabani import Taban, YazmaOturumu


class SaatDilimi(StrEnum):
    OGLE = "12:00"
    IKINDI = "13:30"
    AKSAM = "19:00"
    GECE = "20:30"


class RezervasyonDurumu(StrEnum):
    AKTIF = "aktif"
    IPTAL = "iptal"


class Masa(Taban):
    __tablename__ = "masalar"
    __table_args__ = (CheckConstraint("kapasite BETWEEN 1 AND 100"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    no: Mapped[int] = mapped_column(unique=True)
    kapasite: Mapped[int]
    bolum: Mapped[str]


class Rezervasyon(Taban):
    __tablename__ = "rezervasyonlar"
    __table_args__ = (CheckConstraint("kisi_sayisi BETWEEN 1 AND 100"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    masa_id: Mapped[int] = mapped_column(ForeignKey("masalar.id"))
    kullanici_id: Mapped[int] = mapped_column(ForeignKey("kullanicilar.id"), index=True)
    tarih: Mapped[date] = mapped_column(Date, index=True)
    saat_dilimi: Mapped[SaatDilimi] = mapped_column(Enum(
        SaatDilimi, native_enum=False, create_constraint=True,
        values_callable=lambda dilimler: [dilim.value for dilim in dilimler],
    ))
    kisi_sayisi: Mapped[int]
    durum: Mapped[RezervasyonDurumu] = mapped_column(
        Enum(
            RezervasyonDurumu, native_enum=False, create_constraint=True,
            values_callable=lambda durumlar: [durum.value for durum in durumlar],
        ),
        default=RezervasyonDurumu.AKTIF,
    )
    masa: Mapped[Masa] = relationship()
    kullanici: Mapped[Kullanici] = relationship()

    @property
    def kullanici_adi(self) -> str:
        return self.kullanici.kullanici_adi


Index(
    "ux_rezervasyon_aktif_masa_tarih_saat",
    Rezervasyon.masa_id, Rezervasyon.tarih, Rezervasyon.saat_dilimi,
    unique=True, sqlite_where=Rezervasyon.durum == RezervasyonDurumu.AKTIF,
)


class MasaAyarGirdi(ApiModel):
    model_config = ConfigDict(extra="forbid")

    kapasite: int = Field(ge=1, le=100, strict=True)
    bolum: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]


class MasaGirdi(MasaAyarGirdi):
    no: int = Field(ge=1, le=9999, strict=True)


class MasaCikti(ApiModel):
    id: int
    no: int
    kapasite: int
    bolum: str


class RezervasyonGirdi(ApiModel):
    model_config = ConfigDict(extra="forbid")

    masa_id: int = Field(gt=0, strict=True)
    tarih: date
    saat_dilimi: SaatDilimi
    kisi_sayisi: int = Field(ge=1, le=100, strict=True)


class RezervasyonCikti(ApiModel):
    id: int
    masa: MasaCikti
    tarih: date
    saat_dilimi: SaatDilimi
    kisi_sayisi: int
    durum: Literal["aktif", "iptal", "gecmis"]

    @model_validator(mode="after")
    def gorunen_durum(self):
        if self.durum == "aktif" and saati_gecti(self.tarih, self.saat_dilimi):
            self.durum = "gecmis"
        return self


class PersonelRezervasyonCikti(RezervasyonCikti):
    kullanici_adi: str


masa_router = APIRouter(prefix="/masalar", tags=["Masa"])
rezervasyon_router = APIRouter(prefix="/rezervasyonlar", tags=["Rezervasyon"])
TURKIYE_SAATI = timezone(timedelta(hours=3))


def simdi() -> datetime:
    return datetime.now(TURKIYE_SAATI)


def bugun() -> date:
    return simdi().date()


def saati_gecti(tarih: date, saat_dilimi: SaatDilimi) -> bool:
    baslangic = datetime.combine(tarih, time.fromisoformat(saat_dilimi), TURKIYE_SAATI)
    return baslangic <= simdi()


def zamani_denetle(tarih: date, saat_dilimi: SaatDilimi) -> None:
    if saati_gecti(tarih, saat_dilimi):
        raise HTTPException(422, "Geçmiş tarih veya saate rezervasyon yapılamaz.")


def masa_bul(oturum: Session, masa_id: int) -> Masa:
    masa = oturum.get(Masa, masa_id)
    if masa is None:
        raise HTTPException(404, "Masa bulunamadı.")
    return masa


def dilim_kosullari(tarih: date, saat_dilimi: SaatDilimi):
    return (
        Rezervasyon.tarih == tarih,
        Rezervasyon.saat_dilimi == saat_dilimi,
        Rezervasyon.durum == RezervasyonDurumu.AKTIF,
    )


@masa_router.get("/musait", response_model=list[MasaCikti])
def musait_masalar(
    oturum: Oturum, tarih: date,
    saat_dilimi: Annotated[SaatDilimi, Query(alias="saatDilimi")],
    kisi: Annotated[int, Query(ge=1, le=100)],
) -> list[Masa]:
    zamani_denetle(tarih, saat_dilimi)
    dolu = exists().where(Rezervasyon.masa_id == Masa.id, *dilim_kosullari(tarih, saat_dilimi))
    sorgu = select(Masa).where(Masa.kapasite >= kisi, ~dolu).order_by(Masa.kapasite, Masa.no)
    return list(oturum.scalars(sorgu))


@masa_router.get("", response_model=list[MasaCikti])
def masalari_getir(_personel: Personel, oturum: Oturum) -> list[Masa]:
    return list(oturum.scalars(select(Masa).order_by(Masa.no)))


@masa_router.post("", status_code=201, response_model=MasaCikti)
def masa_ekle(veri: MasaGirdi, _personel: Personel, oturum: YazmaOturumu) -> Masa:
    masa = Masa(**veri.model_dump())
    oturum.add(masa)
    try:
        oturum.commit()
    except IntegrityError as hata:
        oturum.rollback()
        raise HTTPException(409, "Bu masa numarası zaten kullanılıyor.") from hata
    return masa


@masa_router.put("/{masa_id}", response_model=MasaCikti)
def masayi_duzenle(
    masa_id: int, veri: MasaAyarGirdi, _personel: Personel, oturum: YazmaOturumu,
) -> Masa:
    masa = masa_bul(oturum, masa_id)
    an = simdi()
    gerekli_kapasite = oturum.scalar(
        select(func.max(Rezervasyon.kisi_sayisi)).where(
            Rezervasyon.masa_id == masa.id,
            Rezervasyon.durum == RezervasyonDurumu.AKTIF,
            (Rezervasyon.tarih > an.date()) | (
                (Rezervasyon.tarih == an.date()) & (Rezervasyon.saat_dilimi > an.strftime("%H:%M"))
            ),
        ),
    )
    if gerekli_kapasite is not None and veri.kapasite < gerekli_kapasite:
        raise HTTPException(409, "Masanın kapasitesi mevcut bir rezervasyon için yetersiz kalır.")
    masa.kapasite, masa.bolum = veri.kapasite, veri.bolum
    oturum.commit()
    return masa


@rezervasyon_router.post("", status_code=201, response_model=RezervasyonCikti)
def rezervasyon_ekle(veri: RezervasyonGirdi, kullanici: Musteri, oturum: YazmaOturumu) -> Rezervasyon:
    zamani_denetle(veri.tarih, veri.saat_dilimi)
    masa = masa_bul(oturum, veri.masa_id)
    if veri.kisi_sayisi > masa.kapasite:
        raise HTTPException(422, "Masanın kapasitesi kişi sayısı için yetersiz.")

    dolu = oturum.scalar(select(exists().where(
        Rezervasyon.masa_id == masa.id, *dilim_kosullari(veri.tarih, veri.saat_dilimi),
    )))
    dolu_mesaji = "Masa bu saat diliminde dolu. Lütfen başka bir masa seçin."
    if dolu:
        raise HTTPException(409, dolu_mesaji)

    rezervasyon = Rezervasyon(
        masa=masa, kullanici_id=kullanici.id, tarih=veri.tarih,
        saat_dilimi=veri.saat_dilimi, kisi_sayisi=veri.kisi_sayisi,
    )
    oturum.add(rezervasyon)
    try:
        oturum.commit()
    except IntegrityError as hata:
        oturum.rollback()
        raise HTTPException(409, dolu_mesaji) from hata
    return rezervasyon


@rezervasyon_router.get("/benim", response_model=list[RezervasyonCikti])
def rezervasyonlarim(kullanici: Musteri, oturum: Oturum) -> list[Rezervasyon]:
    sorgu = (
        select(Rezervasyon).options(joinedload(Rezervasyon.masa))
        .where(Rezervasyon.kullanici_id == kullanici.id)
        .order_by(Rezervasyon.tarih.desc(), Rezervasyon.saat_dilimi.desc(), Rezervasyon.id.desc())
    )
    return list(oturum.scalars(sorgu))


@rezervasyon_router.get("", response_model=list[PersonelRezervasyonCikti])
def gunluk_rezervasyonlar(
    _personel: Personel, oturum: Oturum, tarih: date | None = None,
) -> list[Rezervasyon]:
    sorgu = (
        select(Rezervasyon).join(Rezervasyon.masa)
        .options(joinedload(Rezervasyon.masa), joinedload(Rezervasyon.kullanici))
        .where(Rezervasyon.tarih == (tarih or bugun()))
        .order_by(Rezervasyon.saat_dilimi, Masa.no, Rezervasyon.id)
    )
    return list(oturum.scalars(sorgu))


@rezervasyon_router.delete("/{rezervasyon_id}", status_code=204)
def rezervasyon_iptal(
    rezervasyon_id: int, kullanici: Musteri, oturum: YazmaOturumu,
) -> Response:
    rezervasyon = oturum.get(Rezervasyon, rezervasyon_id)
    if rezervasyon is None:
        raise HTTPException(404, "Rezervasyon bulunamadı.")
    if rezervasyon.kullanici_id != kullanici.id:
        raise HTTPException(403, "Bu rezervasyon size ait değil.")
    if rezervasyon.durum == RezervasyonDurumu.AKTIF:
        if saati_gecti(rezervasyon.tarih, rezervasyon.saat_dilimi):
            raise HTTPException(409, "Saati geçen rezervasyon iptal edilemez.")
        rezervasyon.durum = RezervasyonDurumu.IPTAL
        oturum.commit()
    return Response(status_code=204)
