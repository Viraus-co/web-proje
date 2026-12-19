from enum import StrEnum

from sqlalchemy import CheckConstraint, Enum, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .veritabani import Taban


class Rol(StrEnum):
    MUSTERI = "musteri"
    PERSONEL = "personel"


class Kullanici(Taban):
    __tablename__ = "kullanicilar"

    id: Mapped[int] = mapped_column(primary_key=True)
    kullanici_adi: Mapped[str] = mapped_column(String(32), unique=True)
    sifre_ozeti: Mapped[str]
    rol: Mapped[Rol] = mapped_column(
        Enum(Rol, native_enum=False, create_constraint=True,
             values_callable=lambda roller: [rol.value for rol in roller]),
        default=Rol.MUSTERI,
    )


class Kategori(Taban):
    __tablename__ = "kategoriler"

    id: Mapped[int] = mapped_column(primary_key=True)
    ad: Mapped[str] = mapped_column(unique=True)
    sira: Mapped[int] = mapped_column(default=0)
    urunler: Mapped[list["Urun"]] = relationship(order_by="Urun.id", back_populates="kategori")


class Urun(Taban):
    __tablename__ = "urunler"
    __table_args__ = (CheckConstraint("fiyat_kurus > 0"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kategori_id: Mapped[int] = mapped_column(ForeignKey("kategoriler.id"))
    ad: Mapped[str]
    aciklama: Mapped[str]
    fiyat_kurus: Mapped[int]
    mevcut: Mapped[bool] = mapped_column(default=True)
    kategori: Mapped[Kategori] = relationship(back_populates="urunler")
