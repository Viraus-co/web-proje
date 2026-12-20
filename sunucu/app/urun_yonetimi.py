from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import ConfigDict, Field, StringConstraints
from sqlalchemy.orm import Session

from .kimlik import Personel
from .modeller import Kategori, Urun
from .semalar import ApiModel, UrunCikti
from .veritabani import YazmaOturumu

router = APIRouter(prefix="/urunler", tags=["Ürün yönetimi"])


class UrunGirdi(ApiModel):
    model_config = ConfigDict(extra="forbid")

    kategori_id: int = Field(gt=0, strict=True)
    ad: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    aciklama: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    fiyat_kurus: int = Field(ge=1, le=100_000_000, strict=True)


class MevcutGirdi(ApiModel):
    model_config = ConfigDict(extra="forbid")

    mevcut: bool = Field(strict=True)


class UrunYonetimCikti(UrunCikti):
    kategori_id: int


def urunu_bul(oturum: Session, urun_id: int) -> Urun:
    urun = oturum.get(Urun, urun_id)
    if urun is None:
        raise HTTPException(404, "Ürün bulunamadı.")
    return urun


def kategoriyi_denetle(oturum: Session, kategori_id: int) -> None:
    if oturum.get(Kategori, kategori_id) is None:
        raise HTTPException(404, "Kategori bulunamadı.")


@router.post("", status_code=201, response_model=UrunYonetimCikti)
def urun_ekle(veri: UrunGirdi, _personel: Personel, oturum: YazmaOturumu) -> Urun:
    kategoriyi_denetle(oturum, veri.kategori_id)
    urun = Urun(**veri.model_dump(), mevcut=True)
    oturum.add(urun)
    oturum.commit()
    return urun


@router.put("/{urun_id}", response_model=UrunYonetimCikti)
def urunu_duzenle(
    urun_id: int, veri: UrunGirdi, _personel: Personel, oturum: YazmaOturumu,
) -> Urun:
    urun = urunu_bul(oturum, urun_id)
    kategoriyi_denetle(oturum, veri.kategori_id)
    urun.kategori_id = veri.kategori_id
    urun.ad = veri.ad
    urun.aciklama = veri.aciklama
    urun.fiyat_kurus = veri.fiyat_kurus
    oturum.commit()
    return urun


@router.patch("/{urun_id}/mevcut", response_model=UrunYonetimCikti)
def urun_durumunu_degistir(
    urun_id: int, veri: MevcutGirdi, _personel: Personel, oturum: YazmaOturumu,
) -> Urun:
    urun = urunu_bul(oturum, urun_id)
    urun.mevcut = veri.mevcut
    oturum.commit()
    return urun
