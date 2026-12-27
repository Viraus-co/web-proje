from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.ayarlar import ayarlari_getir
from app.main import app
from app.rezervasyon import bugun
from app.tohum import PAROLA, tohumla
from app.veritabani import motoru_getir


@pytest.fixture
def istemci(monkeypatch, tmp_path):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    monkeypatch.setenv("SECRET_KEY", "yalniz-testte-kullanilan-sahte-anahtar")
    ayarlari_getir.cache_clear()
    motoru_getir.cache_clear()
    try:
        tohumla()
        with TestClient(app) as client:
            yield client
    finally:
        motoru_getir().dispose()
        motoru_getir.cache_clear()
        ayarlari_getir.cache_clear()


def giris_yap(istemci, ad):
    yanit = istemci.post("/auth/token", data={"username": ad, "password": PAROLA})
    assert yanit.status_code == 200
    govde = yanit.json()
    assert govde["token_type"] == "bearer"
    return {"Authorization": f"Bearer {govde['access_token']}"}


def test_ziyaretci_kategorileri_ve_tukenen_urunu_gorur(istemci):
    yanit = istemci.get("/menu")
    assert yanit.status_code == 200
    kategoriler = yanit.json()
    assert kategoriler[0]["ad"] == "Başlangıçlar"
    urunler = [urun for kategori in kategoriler for urun in kategori["urunler"]]
    assert any(urun["mevcut"] is False for urun in urunler)
    assert urunler[0]["fiyatKurus"] == 18500


def test_kayit_musteri_rolu_verir_ve_sifre_dondurmez(istemci):
    yanit = istemci.post("/auth/kayit", json={"kullaniciAdi": "yeni_musteri", "sifre": PAROLA})
    assert yanit.status_code == 201
    assert set(yanit.json()) == {"id", "kullaniciAdi", "rol"}
    baslik = giris_yap(istemci, "yeni_musteri")
    assert istemci.get("/auth/ben", headers=baslik).json()["rol"] == "musteri"


def test_kayitta_personel_rolu_verilemez(istemci):
    yanit = istemci.post(
        "/auth/kayit",
        json={"kullaniciAdi": "yeni_personel", "sifre": PAROLA, "rol": "personel"},
    )
    assert yanit.status_code == 422


def test_ayni_kullanici_adi_ikinci_kez_alinamaz(istemci):
    yanit = istemci.post("/auth/kayit", json={"kullaniciAdi": "demo_musteri", "sifre": PAROLA})
    assert yanit.status_code == 409


def test_yanlis_sifre_401_doner(istemci):
    yanit = istemci.post("/auth/token", data={"username": "demo_musteri", "password": "yanlis"})
    assert yanit.status_code == 401


def test_tokensiz_korunan_rota_401_doner(istemci):
    assert istemci.get("/personel/ben").status_code == 401


def test_sahte_token_401_doner(istemci):
    yanit = istemci.get("/auth/ben", headers={"Authorization": "Bearer gecersiz"})
    assert yanit.status_code == 401


def test_musteri_personel_rotasina_giremez(istemci):
    baslik = giris_yap(istemci, "demo_musteri")
    assert istemci.get("/personel/ben", headers=baslik).status_code == 403


def test_personel_kendi_rotasina_girer(istemci):
    baslik = giris_yap(istemci, "demo_personel")
    yanit = istemci.get("/personel/ben", headers=baslik)
    assert yanit.status_code == 200
    assert yanit.json()["rol"] == "personel"

def taslak_ac(istemci, baslik, sorgu=""):
    yanit = istemci.post(f"/siparisler{sorgu}", headers=baslik)
    assert yanit.status_code == 201
    return yanit.json()["id"]


def kalem_ekle(istemci, baslik, siparis_id, urun_id, adet=1, **ek):
    return istemci.post(
        f"/siparisler/{siparis_id}/kalemler", headers=baslik,
        json={"urunId": urun_id, "adet": adet, **ek},
    )


def onayla(istemci, baslik, siparis_id):
    return istemci.post(f"/siparisler/{siparis_id}/onayla", headers=baslik)


def durum_degistir(istemci, baslik, siparis_id, durum):
    return istemci.patch(
        f"/siparisler/{siparis_id}/durum", headers=baslik, json={"durum": durum},
    )


def ikinci_musteri(istemci):
    yanit = istemci.post("/auth/kayit", json={"kullaniciAdi": "ikinci_musteri", "sifre": PAROLA})
    assert yanit.status_code == 201
    return giris_yap(istemci, "ikinci_musteri")


def canli_baglan(soket, baslik):
    soket.send_text(baslik["Authorization"].removeprefix("Bearer "))
    assert soket.receive_text() == "baglandi"


def test_canli_siparis_gecersiz_tokeni_reddeder(istemci):
    with istemci.websocket_connect("/siparisler/canli") as soket:
        soket.send_text("gecersiz")
        with pytest.raises(WebSocketDisconnect) as hata:
            soket.receive_text()
        assert hata.value.code == 4401


def test_canli_siparis_mutfak_ve_yalnizca_sahibine_bildirilir(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    diger = ikinci_musteri(istemci)
    personel = giris_yap(istemci, "demo_personel")
    with (
        istemci.websocket_connect("/siparisler/canli") as mutfak,
        istemci.websocket_connect("/siparisler/canli") as sahip,
        istemci.websocket_connect("/siparisler/canli") as baska,
    ):
        canli_baglan(mutfak, personel)
        canli_baglan(sahip, musteri)
        canli_baglan(baska, diger)
        siparis_id = taslak_ac(istemci, musteri)
        assert kalem_ekle(istemci, musteri, siparis_id, 1).status_code == 201
        assert onayla(istemci, musteri, siparis_id).status_code == 200
        assert mutfak.receive_text() == sahip.receive_text() == "yenile"
        assert durum_degistir(istemci, personel, siparis_id, "hazirlaniyor").status_code == 200
        assert sahip.receive_text() == mutfak.receive_text() == "yenile"
        assert durum_degistir(istemci, musteri, siparis_id, "iptal").status_code == 409
        # Diğer müşteriye ve başarısız işlemlere ait sinyal kuyrukta kalmamalı.
        for soket in (baska, sahip, mutfak):
            soket.send_text("izin-verilmeyen-mesaj")
            with pytest.raises(WebSocketDisconnect) as hata:
                soket.receive_text()
            assert hata.value.code == 1008


def test_siparis_fiyatini_sunucu_hesaplar_ve_saklar(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    personel = giris_yap(istemci, "demo_personel")
    siparis_id = taslak_ac(istemci, musteri)
    kalem = kalem_ekle(istemci, musteri, siparis_id, 1, 2, birimFiyatKurus=1)
    assert kalem.status_code == 201
    assert kalem.json()["birimFiyatKurus"] is None
    assert kalem_ekle(istemci, musteri, siparis_id, 2).status_code == 201

    yanit = onayla(istemci, musteri, siparis_id)
    assert yanit.status_code == 200
    assert yanit.json()["durum"] == "alindi"
    assert yanit.json()["toplamKurus"] == 51500

    guncelleme = istemci.put(
        "/urunler/1", headers=personel, json=urun_verisi(
            ad="Fırınlanmış pancar", aciklama="Süzme yoğurt, ceviz ve taze kekik.", fiyat_kurus=20000,
        ),
    )
    assert guncelleme.status_code == 200
    yeni_siparis_id = taslak_ac(istemci, musteri)
    assert kalem_ekle(istemci, musteri, yeni_siparis_id, 1).status_code == 201
    assert onayla(istemci, musteri, yeni_siparis_id).json()["toplamKurus"] == 20000

    gecmis = istemci.get("/siparisler/benim", headers=musteri).json()
    onceki = next(siparis for siparis in gecmis if siparis["id"] == siparis_id)
    assert onceki["toplamKurus"] == 51500
    assert onceki["kalemler"][0]["birimFiyatKurus"] == 18500


def test_tukenmis_urun_onayinda_hicbir_fiyat_yazilmaz(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    siparis_id = taslak_ac(istemci, musteri)
    assert kalem_ekle(istemci, musteri, siparis_id, 1).status_code == 201
    assert kalem_ekle(istemci, musteri, siparis_id, 5).status_code == 201
    yanit = onayla(istemci, musteri, siparis_id)
    assert yanit.status_code == 409
    assert "Kuzu tandır" in yanit.json()["detail"]
    kalemler = istemci.get(f"/siparisler/{siparis_id}/kalemler", headers=musteri).json()
    assert len(kalemler) == 2
    assert all(kalem["birimFiyatKurus"] is None for kalem in kalemler)
    assert istemci.get("/siparisler/benim", headers=musteri).json() == []


def test_taslak_ve_kalem_istegi_tekrarlandiginda_siparis_cogalmaz(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    sorgu = "?islemAnahtari=73e86c1d-a001-4c69-9d9d-5fb7d8718e29"
    siparis_id = taslak_ac(istemci, musteri, sorgu)
    tekrar = istemci.post("/siparisler" + sorgu, headers=musteri)
    assert tekrar.status_code == 200
    assert tekrar.json()["id"] == siparis_id
    assert kalem_ekle(istemci, musteri, siparis_id, 1, 2).status_code == 201
    assert kalem_ekle(istemci, musteri, siparis_id, 1, 2).status_code == 200

    assert onayla(istemci, musteri, siparis_id).json()["toplamKurus"] == 37000
    tekrar = istemci.post("/siparisler" + sorgu, headers=musteri)
    assert tekrar.json()["durum"] == "alindi"
    assert len(tekrar.json()["kalemler"]) == 1
    assert onayla(istemci, musteri, siparis_id).status_code == 409


def test_bos_taslak_onaylanamaz_ve_sifir_adet_kabul_edilmez(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    siparis_id = taslak_ac(istemci, musteri)
    assert kalem_ekle(istemci, musteri, siparis_id, 1, 0).status_code == 422
    assert onayla(istemci, musteri, siparis_id).status_code == 409


def test_baskasinin_siparisine_erisim_ve_degistirme_403(istemci):
    sahibi = giris_yap(istemci, "demo_musteri")
    diger = ikinci_musteri(istemci)
    siparis_id = taslak_ac(istemci, sahibi)
    assert kalem_ekle(istemci, diger, siparis_id, 1).status_code == 403
    assert onayla(istemci, diger, siparis_id).status_code == 403
    assert kalem_ekle(istemci, sahibi, siparis_id, 1).status_code == 201
    assert onayla(istemci, sahibi, siparis_id).status_code == 200
    assert istemci.get(f"/siparisler/{siparis_id}/kalemler", headers=diger).status_code == 403
    assert durum_degistir(istemci, diger, siparis_id, "iptal").status_code == 403
    assert istemci.get("/siparisler/benim", headers=diger).json() == []


def test_personel_siparisi_sirayla_ilerletir(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    personel = giris_yap(istemci, "demo_personel")
    siparis_id = taslak_ac(istemci, musteri)
    assert istemci.get("/siparisler/aktif", headers=personel).json() == []
    assert kalem_ekle(istemci, musteri, siparis_id, 1).status_code == 201
    assert onayla(istemci, musteri, siparis_id).status_code == 200
    assert durum_degistir(istemci, personel, siparis_id, "hazir").status_code == 409
    assert durum_degistir(istemci, personel, siparis_id, "iptal").status_code == 403
    assert durum_degistir(istemci, musteri, siparis_id, "hazirlaniyor").status_code == 403
    for durum in ("hazirlaniyor", "hazir", "teslim"):
        assert durum_degistir(istemci, personel, siparis_id, durum).status_code == 200
        assert istemci.get("/siparisler/benim", headers=musteri).json()[0]["durum"] == durum
        assert durum_degistir(istemci, musteri, siparis_id, "iptal").status_code == 409
    assert istemci.get("/siparisler/aktif", headers=personel).json() == []


def test_siparis_sahibi_alindi_durumunda_iptal_edebilir(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    siparis_id = taslak_ac(istemci, musteri)
    assert kalem_ekle(istemci, musteri, siparis_id, 1).status_code == 201
    assert onayla(istemci, musteri, siparis_id).status_code == 200
    yanit = durum_degistir(istemci, musteri, siparis_id, "iptal")
    assert yanit.status_code == 200
    assert yanit.json()["durum"] == "iptal"


def test_siparis_rotalari_kimlik_ve_rol_denetler(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    personel = giris_yap(istemci, "demo_personel")
    assert istemci.post("/siparisler").status_code == 401
    assert istemci.post("/siparisler", headers=personel).status_code == 403
    assert istemci.get("/siparisler/aktif", headers=musteri).status_code == 403
    assert istemci.get("/siparisler/benim", headers=personel).status_code == 403


def test_mutfak_eskiden_yeniye_ve_gecmis_sayfali(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    personel = giris_yap(istemci, "demo_personel")
    siparisler = [taslak_ac(istemci, musteri), taslak_ac(istemci, musteri)]
    for siparis_id in siparisler:
        assert kalem_ekle(istemci, musteri, siparis_id, 1).status_code == 201
        assert onayla(istemci, musteri, siparis_id).status_code == 200
    aktif = istemci.get("/siparisler/aktif", headers=personel).json()
    assert [siparis["id"] for siparis in aktif] == siparisler
    gecmis = istemci.get("/siparisler/benim?sayfa=2&boyut=1", headers=musteri).json()
    assert [siparis["id"] for siparis in gecmis] == [siparisler[0]]

def test_musteri_en_yeni_aktif_siparisini_sayfalamadan_once_bulur(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    diger = ikinci_musteri(istemci)

    def siparis_ver(baslik):
        siparis_id = taslak_ac(istemci, baslik)
        assert kalem_ekle(istemci, baslik, siparis_id, 1).status_code == 201
        assert onayla(istemci, baslik, siparis_id).status_code == 200
        return siparis_id

    eski_aktif = siparis_ver(musteri)
    yeni_aktif = siparis_ver(musteri)
    iptal = siparis_ver(musteri)
    assert durum_degistir(istemci, musteri, iptal, "iptal").status_code == 200
    siparis_ver(diger)

    yol = "/siparisler/benim?boyut=1"
    assert istemci.get(yol, headers=musteri).json()[0]["id"] == iptal
    assert istemci.get(yol + "&aktif=true", headers=musteri).json()[0]["id"] == yeni_aktif
    assert istemci.get(yol + "&aktif=true&sayfa=2", headers=musteri).json()[0]["id"] == eski_aktif


def rezervasyon_verisi(masa_id=1, *, gun=1, saat="19:00", kisi=2):
    return {
        "masaId": masa_id,
        "tarih": (bugun() + timedelta(days=gun)).isoformat(),
        "saatDilimi": saat,
        "kisiSayisi": kisi,
    }


def musait_masalar(istemci, veri):
    return istemci.get(
        "/masalar/musait",
        params={"tarih": veri["tarih"], "saatDilimi": veri["saatDilimi"], "kisi": veri["kisiSayisi"]},
    )


def test_rezervasyon_saati_geldiginde_iki_listede_de_gecmis_olur(istemci, monkeypatch):
    from app import rezervasyon

    an = datetime(2030, 5, 10, 18, 59, 59, tzinfo=rezervasyon.TURKIYE_SAATI)
    monkeypatch.setattr(rezervasyon, "simdi", lambda: an)
    musteri = giris_yap(istemci, "demo_musteri")
    personel = giris_yap(istemci, "demo_personel")
    veri = rezervasyon_verisi(gun=0, kisi=2)
    kayit = istemci.post("/rezervasyonlar", headers=musteri, json=veri).json()
    assert kayit["durum"] == "aktif"
    iptal = istemci.post("/rezervasyonlar", headers=musteri, json={**veri, "masaId": 2}).json()
    assert istemci.delete(f"/rezervasyonlar/{iptal['id']}", headers=musteri).status_code == 204
    gelecek = {**veri, "saatDilimi": "20:30", "masaId": 3}
    assert istemci.post("/rezervasyonlar", headers=musteri, json=gelecek).status_code == 201

    an += timedelta(seconds=1)
    benim = istemci.get("/rezervasyonlar/benim", headers=musteri).json()
    gunluk = istemci.get("/rezervasyonlar", headers=personel).json()
    for liste in (benim, gunluk):
        assert {r["masa"]["no"]: r["durum"] for r in liste} == {1: "gecmis", 2: "iptal", 3: "aktif"}
    assert istemci.delete(f"/rezervasyonlar/{kayit['id']}", headers=musteri).status_code == 409
    assert musait_masalar(istemci, veri).status_code == 422
    assert istemci.post("/rezervasyonlar", headers=musteri, json={**veri, "masaId": 2}).status_code == 422
    assert musait_masalar(istemci, gelecek).status_code == 200


def test_musait_masalar_kapasiteye_gore_suzulur(istemci):
    yanit = musait_masalar(istemci, rezervasyon_verisi(kisi=4))
    assert yanit.status_code == 200
    assert [masa["no"] for masa in yanit.json()] == [2, 3, 4]


def test_rezervasyon_iptal_edilince_masa_yeniden_musait(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    veri = rezervasyon_verisi()
    yanit = istemci.post("/rezervasyonlar", headers=musteri, json=veri)
    assert yanit.status_code == 201
    assert yanit.json()["masa"]["no"] == 1
    assert "kullaniciAdi" not in yanit.json()
    rez_id = yanit.json()["id"]
    assert all(masa["id"] != 1 for masa in musait_masalar(istemci, veri).json())
    assert istemci.post("/rezervasyonlar", headers=musteri, json=veri).status_code == 409
    assert istemci.delete(f"/rezervasyonlar/{rez_id}", headers=musteri).status_code == 204
    assert any(masa["id"] == 1 for masa in musait_masalar(istemci, veri).json())
    assert istemci.post("/rezervasyonlar", headers=musteri, json=veri).status_code == 201
    gecmis = istemci.get("/rezervasyonlar/benim", headers=musteri).json()
    assert [kayit["durum"] for kayit in gecmis] == ["aktif", "iptal"]


def test_masa_ayni_gun_farkli_saatte_rezerve_edilebilir(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    for saat in ("12:00", "19:00"):
        yanit = istemci.post("/rezervasyonlar", headers=musteri, json=rezervasyon_verisi(saat=saat))
        assert yanit.status_code == 201


def test_gecmis_tarih_yanlis_dilim_ve_yetersiz_kapasite_422(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    assert musait_masalar(istemci, rezervasyon_verisi(gun=-1)).status_code == 422
    for veri in (
        rezervasyon_verisi(gun=-1),
        rezervasyon_verisi(saat="18:00"),
        rezervasyon_verisi(kisi=3),
    ):
        assert istemci.post("/rezervasyonlar", headers=musteri, json=veri).status_code == 422


def test_rezervasyon_sahipligi_korumali(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    diger = ikinci_musteri(istemci)
    yanit = istemci.post("/rezervasyonlar", headers=musteri, json=rezervasyon_verisi())
    assert yanit.status_code == 201
    rez_id = yanit.json()["id"]
    assert istemci.delete(f"/rezervasyonlar/{rez_id}", headers=diger).status_code == 403
    assert istemci.get("/rezervasyonlar/benim", headers=diger).json() == []


def test_rezervasyon_ve_masa_rolleri(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    personel = giris_yap(istemci, "demo_personel")
    assert istemci.post("/rezervasyonlar", json=rezervasyon_verisi()).status_code == 401
    assert istemci.post("/rezervasyonlar", headers=personel, json=rezervasyon_verisi()).status_code == 403
    assert istemci.get("/masalar", headers=musteri).status_code == 403
    assert istemci.get("/rezervasyonlar", headers=musteri).status_code == 403


def test_personel_masa_tanimlar_ve_gunluk_listeyi_gorur(istemci):
    personel = giris_yap(istemci, "demo_personel")
    musteri = giris_yap(istemci, "demo_musteri")
    masa = {"no": 8, "kapasite": 8, "bolum": "Bahçe"}
    yanit = istemci.post("/masalar", headers=personel, json=masa)
    assert yanit.status_code == 201
    masa_id = yanit.json()["id"]
    assert istemci.post("/masalar", headers=personel, json=masa).status_code == 409
    veri = rezervasyon_verisi(masa_id, kisi=7)
    assert istemci.post("/rezervasyonlar", headers=musteri, json=veri).status_code == 201
    gunluk = istemci.get("/rezervasyonlar", headers=personel, params={"tarih": veri["tarih"]}).json()
    assert [(kayit["masa"]["no"], kayit["kullaniciAdi"]) for kayit in gunluk] == [(8, "demo_musteri")]
    assert istemci.get(
        "/rezervasyonlar", headers=personel, params={"tarih": rezervasyon_verisi(gun=2)["tarih"]},
    ).json() == []
    assert istemci.put(
        f"/masalar/{masa_id}", headers=personel, json={"kapasite": 6, "bolum": "Bahçe"},
    ).status_code == 409
    assert istemci.put(
        f"/masalar/{masa_id}", headers=personel, json={"kapasite": 9, "bolum": "Teras"},
    ).json()["bolum"] == "Teras"


def test_es_zamanli_rezervasyonda_yalnizca_bir_istek_basarili(istemci):
    basliklar = [giris_yap(istemci, "demo_musteri"), ikinci_musteri(istemci)]
    veri = rezervasyon_verisi()
    engel = Barrier(2)

    def ayirt(baslik):
        engel.wait(timeout=5)
        return istemci.post("/rezervasyonlar", headers=baslik, json=veri).status_code

    with ThreadPoolExecutor(max_workers=2) as havuz:
        kodlar = list(havuz.map(ayirt, basliklar))
    assert sorted(kodlar) == [201, 409]


def test_kismi_indeks_ayni_dilimde_ikinci_aktif_rezervasyonu_engeller(istemci):
    from datetime import date

    from sqlalchemy.exc import IntegrityError
    from sqlalchemy.orm import Session

    from app.rezervasyon import Rezervasyon, SaatDilimi

    musteri = giris_yap(istemci, "demo_musteri")
    veri = rezervasyon_verisi()
    assert istemci.post("/rezervasyonlar", headers=musteri, json=veri).status_code == 201
    with Session(motoru_getir()) as oturum:
        oturum.add(Rezervasyon(
            masa_id=1, kullanici_id=2, tarih=date.fromisoformat(veri["tarih"]),
            saat_dilimi=SaatDilimi.AKSAM, kisi_sayisi=2,
        ))
        with pytest.raises(IntegrityError, match="UNIQUE constraint failed"):
            oturum.flush()

def urun_verisi(*, kategori_id=1, ad="Taze salata", aciklama="Mevsim yeşillikleri.", fiyat_kurus=12550):
    return {"kategoriId": kategori_id, "ad": ad, "aciklama": aciklama, "fiyatKurus": fiyat_kurus}


def test_personel_urunu_ekler_duzenler_ve_satis_durumunu_degistirir(istemci):
    personel = giris_yap(istemci, "demo_personel")
    yanit = istemci.post("/urunler", headers=personel, json=urun_verisi(ad=" Taze salata "))
    assert yanit.status_code == 201
    urun_id = yanit.json()["id"]
    assert yanit.json()["ad"] == "Taze salata"
    menu = istemci.get("/menu").json()
    assert any(urun["id"] == urun_id and urun["fiyatKurus"] == 12550 for urun in menu[0]["urunler"])

    yanit = istemci.patch(f"/urunler/{urun_id}/mevcut", headers=personel, json={"mevcut": False})
    assert yanit.status_code == 200
    assert yanit.json()["mevcut"] is False
    yanit = istemci.put(
        f"/urunler/{urun_id}", headers=personel, json=urun_verisi(kategori_id=2, fiyat_kurus=15025),
    )
    assert yanit.status_code == 200
    assert yanit.json()["mevcut"] is False
    assert yanit.json()["kategoriId"] == 2
    menu = istemci.get("/menu").json()
    assert all(urun["id"] != urun_id for urun in menu[0]["urunler"])
    urun = next(urun for urun in menu[1]["urunler"] if urun["id"] == urun_id)
    assert urun["fiyatKurus"] == 15025
    assert urun["mevcut"] is False
    assert istemci.patch(
        f"/urunler/{urun_id}/mevcut", headers=personel, json={"mevcut": True},
    ).json()["mevcut"] is True


def test_urun_yonetimi_yalnizca_personele_acik(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    istekler = (
        ("POST", "/urunler", urun_verisi()),
        ("PUT", "/urunler/1", urun_verisi()),
        ("PATCH", "/urunler/1/mevcut", {"mevcut": False}),
    )
    for metot, yol, veri in istekler:
        assert istemci.request(metot, yol, json=veri).status_code == 401
        assert istemci.request(metot, yol, headers=musteri, json=veri).status_code == 403


def test_urun_yonetimi_gecersiz_girdi_ve_bilinmeyen_kaynagi_reddeder(istemci):
    personel = giris_yap(istemci, "demo_personel")
    for veri in (urun_verisi(fiyat_kurus=0), urun_verisi(fiyat_kurus=1.23), urun_verisi(ad=" ")):
        assert istemci.post("/urunler", headers=personel, json=veri).status_code == 422
    assert istemci.post("/urunler", headers=personel, json=urun_verisi(kategori_id=999)).status_code == 404
    assert istemci.put("/urunler/999", headers=personel, json=urun_verisi()).status_code == 404
    assert istemci.patch("/urunler/1/mevcut", headers=personel, json={"mevcut": "false"}).status_code == 422


def test_taslak_acildiktan_sonra_tukenen_urun_onaylanamaz(istemci):
    musteri = giris_yap(istemci, "demo_musteri")
    personel = giris_yap(istemci, "demo_personel")
    siparis_id = taslak_ac(istemci, musteri)
    assert kalem_ekle(istemci, musteri, siparis_id, 1).status_code == 201
    assert istemci.patch("/urunler/1/mevcut", headers=personel, json={"mevcut": False}).status_code == 200
    assert onayla(istemci, musteri, siparis_id).status_code == 409
    assert istemci.patch("/urunler/1/mevcut", headers=personel, json={"mevcut": True}).status_code == 200
    assert onayla(istemci, musteri, siparis_id).status_code == 200
