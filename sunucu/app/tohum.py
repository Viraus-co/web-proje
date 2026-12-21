from sqlalchemy import select
from sqlalchemy.orm import Session

from .kimlik import sifreyi_ozetle
from .modeller import Kategori, Kullanici, Rol, Urun
from .rezervasyon import Masa
from .veritabani import Taban, motoru_getir

PAROLA = "Deneme2026!"
MASALAR = ((1, 2, "Salon"), (2, 4, "Salon"), (3, 4, "Teras"), (4, 6, "Teras"))
MENU = (
    ("Başlangıçlar", (
        ("Fırınlanmış pancar", "Süzme yoğurt, ceviz ve taze kekik.", 18500, True),
        ("Günün çorbası", "Mevsim sebzeleri ve kızarmış ekşi maya ekmeği.", 14500, True),
    )),
    ("Ana yemekler", (
        ("Taş fırın tavuk", "Fırın patates, limon ve taze otlar.", 36500, True),
        ("Mantarlı erişte", "Kültür mantarı, tereyağı ve eski kaşar.", 29500, True),
        ("Kuzu tandır", "İsli patlıcan püresi ve fırınlanmış soğan.", 49500, False),
    )),
    ("Tatlılar", (
        ("Fırın sütlaç", "Tarçın ve kavrulmuş fındık.", 15500, True),
    )),
)


def tohumla() -> None:
    motor = motoru_getir()
    Taban.metadata.create_all(motor)
    with Session(motor) as oturum, oturum.begin():
        for rol, kullanici_adi in ((Rol.MUSTERI, "demo_musteri"), (Rol.PERSONEL, "demo_personel")):
            kullanici = oturum.scalar(select(Kullanici).where(Kullanici.kullanici_adi == kullanici_adi))
            if kullanici is None:
                oturum.add(Kullanici(kullanici_adi=kullanici_adi, sifre_ozeti=sifreyi_ozetle(PAROLA), rol=rol))

        mevcut_masa_numaralari = set(oturum.scalars(select(Masa.no)))
        oturum.add_all(
            Masa(no=no, kapasite=kapasite, bolum=bolum)
            for no, kapasite, bolum in MASALAR if no not in mevcut_masa_numaralari
        )

        for sira, (kategori_adi, urunler) in enumerate(MENU):
            kategori = oturum.scalar(select(Kategori).where(Kategori.ad == kategori_adi))
            if kategori is None:
                kategori = Kategori(ad=kategori_adi, sira=sira)
                oturum.add(kategori)
                oturum.flush()
            mevcut_adlar = {urun.ad for urun in kategori.urunler}
            kategori.urunler.extend(
                Urun(ad=ad, aciklama=aciklama, fiyat_kurus=fiyat, mevcut=mevcut)
                for ad, aciklama, fiyat, mevcut in urunler if ad not in mevcut_adlar
            )


if __name__ == "__main__":
    tohumla()
    print("Örnek menü, masalar ve deneme hesapları hazır.")
