import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiHatasi, hataMesaji, jsonIstek } from './api';
import { useApiListesi } from './useApiListesi';
import { useOturum } from './oturum';
import { BosDurum, DurumRozeti } from './sayfaBilesenleri';
import { REZERVASYON_FOTOGRAFI } from './sayfaGorselleri';
import {
  bugununTarihi, EN_COK_KISI, rezervasyonZamani, saatDilimiMi, SAAT_DILIMLERI, tarihiBicimle, useRezervasyonSaati,
  type Masa, type Rezervasyon, type SaatDilimi,
} from './rezervasyonApi';

interface Arama {
  tarih: string;
  saatDilimi: SaatDilimi;
  kisi: string;
}

function aramayiOku(parametreler: URLSearchParams): Arama | null {
  const tarih = parametreler.get('tarih');
  const saatDilimi = parametreler.get('saatDilimi');
  const kisi = parametreler.get('kisi');
  if (!tarih || !/^\d{4}-\d{2}-\d{2}$/.test(tarih) || !saatDilimiMi(saatDilimi)
      || !kisi || !/^\d{1,3}$/.test(kisi)) return null;
  const tarihNesnesi = new Date(tarih + 'T00:00:00Z');
  const kisiSayisi = Number(kisi);
  if (!Number.isFinite(tarihNesnesi.getTime()) || tarihNesnesi.toISOString().slice(0, 10) !== tarih
      || kisiSayisi < 1 || kisiSayisi > EN_COK_KISI) return null;
  return { tarih, saatDilimi, kisi: String(kisiSayisi) };
}

function MasaAramaFormu({ arama, engelli, ara, simdi }: {
  arama: Arama | null;
  simdi: number;
  engelli: boolean;
  ara: (arama: Arama) => void;
}) {
  const [tarih, setTarih] = useState(arama?.tarih ?? bugununTarihi);
  const [tercih, setTercih] = useState<SaatDilimi>(arama?.saatDilimi ?? '19:00');
  const saatler = SAAT_DILIMLERI.filter((saatDilimi) =>
    Date.parse(rezervasyonZamani({ tarih, saatDilimi })) > simdi,
  );
  const saatDilimi = saatler.includes(tercih) ? tercih : saatler[0];
  const [kisi, setKisi] = useState(arama?.kisi ?? '2');

  function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault();
    if (!saatDilimi) return;
    ara({ tarih, saatDilimi, kisi: String(Number(kisi)) });
  }

  return (
    <form onSubmit={gonder} className="masa-arama-formu">
      <fieldset disabled={engelli}>
        <legend className="ekran-okuyucu">Müsait masa ara</legend>
        <div className="form-alani masa-arama-tarih">
          <label htmlFor="masa-tarih">Tarih</label>
          <input id="masa-tarih" type="date" min={bugununTarihi()} value={tarih} onChange={(olay) => setTarih(olay.target.value)} required />
        </div>
        <div className="form-alani">
          <label htmlFor="masa-saat">Saat</label>
          <select id="masa-saat" value={saatDilimi ?? ''} disabled={!saatDilimi} onChange={(olay) => {
            const secim = olay.target.value;
            if (saatDilimiMi(secim)) setTercih(secim);
          }}>
            {!saatDilimi && <option value="">Saat kalmadı</option>}
            {saatler.map((dilim) => <option key={dilim}>{dilim}</option>)}
          </select>
        </div>
        <div className="form-alani">
          <label htmlFor="masa-kisi">Kişi sayısı</label>
          <input id="masa-kisi" type="number" min="1" max={EN_COK_KISI} value={kisi} onChange={(olay) => setKisi(olay.target.value)} required />
        </div>
        <button className="birincil" type="submit" disabled={!saatDilimi}>Müsait masa bul</button>
      </fieldset>
      {tarih && !saatDilimi && <p role="status">Bu günün tüm saatleri geçti. Lütfen ileri bir tarih seçin.</p>}
    </form>
  );
}

export function RezervasyonSayfasi() {
  const [parametreler, setParametreler] = useSearchParams();
  const arama = aramayiOku(parametreler);
  const [hata, setHata] = useState<{ sorgu: string; mesaj: string } | null>(null);
  const sonucBasligi = useRef<HTMLHeadingElement>(null);
  const odakIsteniyor = useRef(false);
  const [islem, setIslem] = useState<number | null>(null);
  const islemSuruyor = useRef(false);
  const { kullanici, token } = useOturum();
  const yonlendir = useNavigate();
  const sorgu = arama ? new URLSearchParams({ ...arama }).toString() : null;
  const simdi = useRezervasyonSaati();
  const saatiGecti = arama && Date.parse(rezervasyonZamani(arama)) <= simdi;
  const liste = useApiListesi<Masa>(sorgu && !saatiGecti ? '/masalar/musait?' + sorgu : null);

  useEffect(() => {
    if (!odakIsteniyor.current || !sorgu) return;
    sonucBasligi.current?.focus();
    odakIsteniyor.current = false;
  }, [sorgu]);

  function masalariAra(secim: Arama) {
    setHata(null);
    const yeni = new URLSearchParams({ ...secim });
    if (yeni.toString() === sorgu) {
      liste.yenile();
      sonucBasligi.current?.focus();
    } else {
      odakIsteniyor.current = true;
      setParametreler(yeni);
    }
  }

  async function masaAyirt(masa: Masa) {
    if (!arama || !sorgu || !token || kullanici?.rol !== 'musteri' || islemSuruyor.current) return;
    islemSuruyor.current = true;
    setIslem(masa.id);
    setHata(null);
    try {
      const rezervasyon = await jsonIstek<Rezervasyon>('/rezervasyonlar', token, 'POST', {
        masaId: masa.id, tarih: arama.tarih, saatDilimi: arama.saatDilimi, kisiSayisi: Number(arama.kisi),
      });
      yonlendir('/rezervasyonlarim', { state: { rezervasyonId: rezervasyon.id } });
    } catch (sorun) {
      setHata({ sorgu, mesaj: hataMesaji(sorun, 'Rezervasyon kaydedilemedi. Lütfen tekrar deneyin.') });
      if (sorun instanceof ApiHatasi && [409, 422].includes(sorun.kod)) liste.yenile();
    } finally {
      islemSuruyor.current = false;
      setIslem(null);
    }
  }

  return (
    <section className="icerik siparis-sayfasi">
      <div className="rezervasyon-karsilama">
        <div className="rezervasyon-paneli">
          <h1>Masa ayırt</h1>
          <MasaAramaFormu simdi={simdi} key={sorgu} arama={arama} engelli={islem !== null} ara={masalariAra} />
        </div>
        <img
          className="rezervasyon-fotograf"
          src={REZERVASYON_FOTOGRAFI}
          alt=""
          width={1120}
          height={747}
          decoding="async"
        />
      </div>

      {hata && hata.sorgu === sorgu && <p className="hata" role="alert">{hata.mesaj}</p>}
      {saatiGecti && <p role="status">Aradığınız saat geçti. Lütfen yeni bir tarih veya saat seçin.</p>}
      {arama && !saatiGecti && (
        <section className="masa-sonuc-bolumu" aria-labelledby="masa-sonuclari">
          <div className="alt-baslik">
            <div>
              <h2 id="masa-sonuclari" ref={sonucBasligi} tabIndex={-1}>Müsait masalar</h2>
              {!liste.hata && <p>{tarihiBicimle(arama.tarih)} · {arama.saatDilimi} · {arama.kisi} kişi</p>}
            </div>
            {!kullanici && Boolean(liste.veri?.length) && !liste.hata && (
              <Link className="dugme kenarli" to={'/giris?donus=rezervasyon&' + sorgu}>Masa ayırtmak için giriş yap</Link>
            )}
          </div>
          {liste.yukleniyor && <p className="bildirim" role="status">Masalar kontrol ediliyor…</p>}
          {liste.hata && (
            <div className="liste-hatasi">
              <p className="hata" role="alert">{liste.hata}</p>
              <button onClick={liste.yenile}>Tekrar dene</button>
            </div>
          )}
          {!liste.yukleniyor && !liste.hata && liste.veri?.length === 0 && (
            <BosDurum baslik="Bu seçim için müsait masa yok." aciklama="Başka bir saat veya tarih deneyin." />
          )}
          {!liste.hata && Boolean(liste.veri?.length) && (
            <div className="masa-izgarasi">
              {liste.veri?.map((masa) => (
                <article className="siparis-karti masa-karti" key={masa.id}>
                  <div className="siparis-baslik">
                    <h3>Masa {masa.no}</h3>
                    <DurumRozeti ton="onay">Müsait</DurumRozeti>
                  </div>
                  <p>{masa.bolum} · {masa.kapasite} kişilik</p>
                  {kullanici?.rol === 'musteri' && (
                    <button
                      className="birincil"
                      aria-label={'Masa ' + masa.no + ' ayırt'}
                      disabled={liste.yukleniyor || islem !== null}
                      onClick={() => masaAyirt(masa)}
                    >
                      {islem === masa.id ? 'Ayrılıyor…' : 'Masa ayırt'}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </section>
  );
}
