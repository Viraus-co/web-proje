from datetime import datetime, timezone
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Response
from pydantic import Field
from sqlalchemy import CheckConstraint, Enum, ForeignKey, UniqueConstraint, select
from sqlalchemy.orm import Mapped, Session, mapped_column, relationship, selectinload

from .canli_siparis import siparis_degisti
from .kimlik import MevcutKullanici, Musteri, Oturum, Personel
from .modeller import Kullanici, Rol, Urun
from .semalar import ApiModel
from .veritabani import Taban, YazmaOturumu


class Durum(StrEnum):
    TASLAK = "taslak"
    ALINDI = "alindi"
    HAZIRLANIYOR = "hazirlaniyor"
    HAZIR = "hazir"
    TESLIM = "teslim"
    IPTAL = "iptal"


class Siparis(Taban):
    __tablename__ = "siparisler"
    __table_args__ = (UniqueConstraint("kullanici_id", "islem_anahtari"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kullanici_id: Mapped[int] = mapped_column(ForeignKey("kullanicilar.id"), index=True)
    olusturma_zamani: Mapped[str]
    durum: Mapped[Durum] = mapped_column(
        Enum(
            Durum, native_enum=False, create_constraint=True,
            values_callable=lambda durumlar: [durum.value for durum in durumlar],
        ),
        default=Durum.TASLAK,
    )
    toplam_kurus: Mapped[int | None]
    islem_anahtari: Mapped[str | None]
    kalemler: Mapped[list["SiparisKalemi"]] = relationship(
        order_by="SiparisKalemi.id", back_populates="siparis", cascade="all, delete-orphan",
    )


class SiparisKalemi(Taban):
    __tablename__ = "siparis_kalemleri"
    __table_args__ = (
        UniqueConstraint("siparis_id", "urun_id"),
        CheckConstraint("adet BETWEEN 1 AND 99"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    siparis_id: Mapped[int] = mapped_column(ForeignKey("siparisler.id"))
    urun_id: Mapped[int] = mapped_column(ForeignKey("urunler.id"))
    adet: Mapped[int]
    birim_fiyat_kurus: Mapped[int | None]
    siparis: Mapped[Siparis] = relationship(back_populates="kalemler")
    urun: Mapped[Urun] = relationship()

    @property
    def urun_adi(self) -> str:
        return self.urun.ad


class KalemGirdi(ApiModel):
    urun_id: int = Field(gt=0, strict=True)
    adet: int = Field(ge=1, le=99, strict=True)


class KalemCikti(KalemGirdi):
    id: int
    urun_adi: str
    birim_fiyat_kurus: int | None


class SiparisCikti(ApiModel):
    id: int
    durum: Durum
    olusturma_zamani: datetime
    toplam_kurus: int | None
    kalemler: list[KalemCikti]


class DurumGirdi(ApiModel):
    durum: Durum


router = APIRouter(prefix="/siparisler", tags=["Sipariş"])
AKTIF_DURUMLAR = (Durum.ALINDI, Durum.HAZIRLANIYOR, Durum.HAZIR)
GECISLER = {
    Durum.ALINDI: {Durum.HAZIRLANIYOR, Durum.IPTAL},
    Durum.HAZIRLANIYOR: {Durum.HAZIR},
    Durum.HAZIR: {Durum.TESLIM},
}


def siparis_sorgusu():
    return select(Siparis).options(selectinload(Siparis.kalemler).joinedload(SiparisKalemi.urun))


def siparisi_bul(oturum: Session, siparis_id: int) -> Siparis:
    siparis = oturum.scalar(siparis_sorgusu().where(Siparis.id == siparis_id))
    if siparis is None:
        raise HTTPException(404, "Sipariş bulunamadı.")
    return siparis


def sahipligi_denetle(siparis: Siparis, kullanici: Kullanici) -> None:
    if siparis.kullanici_id != kullanici.id:
        raise HTTPException(403, "Bu sipariş size ait değil.")


@router.post("", status_code=201, response_model=SiparisCikti)
def taslak_olustur(
    kullanici: Musteri, oturum: YazmaOturumu, yanit: Response,
    islem_anahtari: Annotated[UUID | None, Query(alias="islemAnahtari")] = None,
) -> Siparis:
    anahtar = str(islem_anahtari) if islem_anahtari else None
    if anahtar is not None:
        mevcut = oturum.scalar(siparis_sorgusu().where(
            Siparis.kullanici_id == kullanici.id, Siparis.islem_anahtari == anahtar,
        ))
        if mevcut is not None:
            yanit.status_code = 200
            return mevcut

    siparis = Siparis(
        kullanici_id=kullanici.id, islem_anahtari=anahtar, kalemler=[],
        olusturma_zamani=datetime.now(timezone.utc).isoformat(),
    )
    oturum.add(siparis)
    oturum.commit()
    return siparis


@router.get("/benim", response_model=list[SiparisCikti])
def siparislerim(
    kullanici: Musteri, oturum: Oturum,
    sayfa: Annotated[int, Query(ge=1)] = 1,
    boyut: Annotated[int, Query(ge=1, le=50)] = 10,
    aktif: bool = False,
) -> list[Siparis]:
    durum_kosulu = Siparis.durum.in_(AKTIF_DURUMLAR) if aktif else Siparis.durum != Durum.TASLAK
    sorgu = (
        siparis_sorgusu()
        .where(Siparis.kullanici_id == kullanici.id, durum_kosulu)
        .order_by(Siparis.olusturma_zamani.desc(), Siparis.id.desc())
        .offset((sayfa - 1) * boyut)
        .limit(boyut)
    )
    return list(oturum.scalars(sorgu))


@router.get("/aktif", response_model=list[SiparisCikti])
def aktif_siparisler(_personel: Personel, oturum: Oturum) -> list[Siparis]:
    sorgu = (
        siparis_sorgusu()
        .where(Siparis.durum.in_(AKTIF_DURUMLAR))
        .order_by(Siparis.olusturma_zamani, Siparis.id)
    )
    return list(oturum.scalars(sorgu))


@router.get("/{siparis_id}/kalemler", response_model=list[KalemCikti])
def kalemleri_getir(siparis_id: int, kullanici: MevcutKullanici, oturum: Oturum) -> list[SiparisKalemi]:
    siparis = siparisi_bul(oturum, siparis_id)
    if kullanici.rol == Rol.MUSTERI:
        sahipligi_denetle(siparis, kullanici)
    return siparis.kalemler


@router.post("/{siparis_id}/kalemler", status_code=201, response_model=KalemCikti)
def kalem_ekle(
    siparis_id: int, veri: KalemGirdi, kullanici: Musteri, oturum: YazmaOturumu, yanit: Response,
) -> SiparisKalemi:
    siparis = siparisi_bul(oturum, siparis_id)
    sahipligi_denetle(siparis, kullanici)
    if siparis.durum != Durum.TASLAK:
        raise HTTPException(409, "Yalnızca taslak siparişe kalem eklenebilir.")

    urun = oturum.get(Urun, veri.urun_id)
    if urun is None:
        raise HTTPException(404, "Ürün bulunamadı.")
    kalem = next((kalem for kalem in siparis.kalemler if kalem.urun_id == urun.id), None)
    if kalem is None:
        kalem = SiparisKalemi(urun=urun, adet=veri.adet)
        siparis.kalemler.append(kalem)
    else:
        kalem.adet = veri.adet
        yanit.status_code = 200

    oturum.commit()
    return kalem


@router.post("/{siparis_id}/onayla", response_model=SiparisCikti)
def siparisi_onayla(
    siparis_id: int, kullanici: Musteri, oturum: YazmaOturumu, bildirimler: BackgroundTasks,
) -> Siparis:
    siparis = siparisi_bul(oturum, siparis_id)
    sahipligi_denetle(siparis, kullanici)
    if siparis.durum != Durum.TASLAK or not siparis.kalemler:
        raise HTTPException(409, "Yalnızca ürün içeren bir taslak onaylanabilir.")

    for kalem in siparis.kalemler:
        if not kalem.urun.mevcut:
            raise HTTPException(409, f"{kalem.urun.ad} tükendi. Ürünü sepetten çıkarıp tekrar deneyin.")

    for kalem in siparis.kalemler:
        kalem.birim_fiyat_kurus = kalem.urun.fiyat_kurus
    siparis.toplam_kurus = sum(kalem.urun.fiyat_kurus * kalem.adet for kalem in siparis.kalemler)
    siparis.durum = Durum.ALINDI
    oturum.commit()
    bildirimler.add_task(siparis_degisti, siparis.kullanici_id)
    return siparis


@router.patch("/{siparis_id}/durum", response_model=SiparisCikti)
def durum_degistir(
    siparis_id: int, veri: DurumGirdi, kullanici: MevcutKullanici, oturum: YazmaOturumu,
    bildirimler: BackgroundTasks,
) -> Siparis:
    siparis = siparisi_bul(oturum, siparis_id)
    if kullanici.rol == Rol.MUSTERI:
        sahipligi_denetle(siparis, kullanici)
        if veri.durum != Durum.IPTAL:
            raise HTTPException(403, "Müşteriler yalnızca kendi siparişlerini iptal edebilir.")
    elif veri.durum == Durum.IPTAL:
        raise HTTPException(403, "Siparişi yalnızca müşteri iptal edebilir.")

    if veri.durum not in GECISLER.get(siparis.durum, set()):
        raise HTTPException(409, "Sipariş bu duruma geçirilemez.")
    siparis.durum = veri.durum
    oturum.commit()
    bildirimler.add_task(siparis_degisti, siparis.kullanici_id)
    return siparis
