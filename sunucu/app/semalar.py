from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

from .modeller import Rol


class ApiModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, from_attributes=True,
    )


class KayitGirdi(ApiModel):
    model_config = ConfigDict(extra="forbid")

    kullanici_adi: str = Field(pattern=r"^[a-zA-Z0-9_]{3,32}$")
    sifre: str = Field(min_length=8, max_length=72)

    @field_validator("sifre")
    @classmethod
    def bcrypt_sinirini_denetle(cls, sifre: str) -> str:
        if len(sifre.encode("utf-8")) > 72:
            raise ValueError("Şifre UTF-8 biçiminde en fazla 72 bayt olabilir.")
        return sifre


class KullaniciCikti(ApiModel):
    id: int
    kullanici_adi: str
    rol: Rol


class TokenCikti(ApiModel):
    access_token: str = Field(serialization_alias="access_token")
    token_type: str = Field(default="bearer", serialization_alias="token_type")


class UrunCikti(ApiModel):
    id: int
    ad: str
    aciklama: str
    fiyat_kurus: int
    mevcut: bool


class KategoriCikti(ApiModel):
    id: int
    ad: str
    urunler: list[UrunCikti]
