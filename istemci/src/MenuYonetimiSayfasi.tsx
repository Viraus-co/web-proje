import { useRef, useState, type FormEvent } from 'react';
import { hataMesaji, jsonIstek, type Kategori, type Urun } from './api';
import { useApiListesi } from './useApiListesi';
import { useOturum } from './oturum';
import { yemekFotografi } from './menuGorselleri';
import { BosDurum, DurumRozeti, PersonelFormPenceresi, SayfaBasligi } from './sayfaBilesenleri';
import { tutariBicimle } from './siparisApi';

interface UrunFormu {
  kategoriId: string;
  ad: string;
  aciklama: string;
  fiyat: string;
}

const BOS_FORM: UrunFormu = { kategoriId: '', ad: '', aciklama: '', fiyat: '' };
const FIYAT_DESENI = '[0-9]{1,7}([,.][0-9]{1,2})?';

function kurusaCevir(fiyat: string): number | null {
  const temiz = fiyat.trim();
  if (!new RegExp('^' + FIYAT_DESENI + '$').test(temiz)) return null;
  const [lira, kurus = ''] = temiz.replace(',', '.').split('.');
  const tutar = Number(lira) * 100 + Number(kurus.padEnd(2, '0'));
  return tutar >= 1 && tutar <= 100_000_000 ? tutar : null;
}

export function MenuYonetimiSayfasi() {
  const { token } = useOturum();
  const menu = useApiListesi<Kategori>('/menu');
  const [form, setForm] = useState(BOS_FORM);
  const [duzenlenen, setDuzenlenen] = useState<number | null>(null);
  const [islem, setIslem] = useState<'kaydet' | number | null>(null);
  const [formHatasi, setFormHatasi] = useState('');
  const [hata, setHata] = useState('');
  const [bildirim, setBildirim] = useState('');
  const [arama, setArama] = useState('');
  const [kategoriFiltresi, setKategoriFiltresi] = useState('');
  const [satisFiltresi, setSatisFiltresi] = useState('');
  const pencere = useRef<HTMLDialogElement>(null);

  function alanDegistir(alan: keyof UrunFormu, deger: string) {
    setForm((onceki) => ({ ...onceki, [alan]: deger }));
  }

  function formuAc(kategori?: Kategori, urun?: Urun) {
    setDuzenlenen(urun?.id ?? null);
    setForm(kategori && urun ? {
      kategoriId: String(kategori.id),
      ad: urun.ad,
      aciklama: urun.aciklama,
      fiyat: (urun.fiyatKurus / 100).toFixed(2).replace('.', ','),
    } : { ...BOS_FORM, kategoriId: kategoriFiltresi });
    setFormHatasi('');
    setHata('');
    setBildirim('');
    pencere.current?.showModal();
  }

  function filtreleriTemizle() {
    setArama('');
    setKategoriFiltresi('');
    setSatisFiltresi('');
  }

  async function kaydet(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault();
    if (!token || islem !== null) return;
    setFormHatasi('');
    const fiyatKurus = kurusaCevir(form.fiyat);
    if (fiyatKurus === null) {
      setFormHatasi('Fiyatı 0,01 TL ile 1.000.000 TL arasında, en fazla iki ondalık basamakla girin.');
      return;
    }
    const veri = {
      kategoriId: Number(form.kategoriId),
      ad: form.ad.trim(),
      aciklama: form.aciklama.trim(),
      fiyatKurus,
    };
    setIslem('kaydet');
    try {
      const urun = await jsonIstek<Urun>(
        duzenlenen === null ? '/urunler' : '/urunler/' + duzenlenen,
        token, duzenlenen === null ? 'POST' : 'PUT', veri,
      );
      pencere.current?.close();
      setBildirim(urun.ad + ' kaydedildi.');
      menu.yenile();
    } catch (sorun) {
      setFormHatasi(hataMesaji(sorun, 'Ürün kaydedilemedi. Lütfen tekrar deneyin.'));
    } finally {
      setIslem(null);
    }
  }

  async function mevcutDurumunuDegistir(urun: Urun) {
    if (!token || islem !== null) return;
    setIslem(urun.id);
    setHata('');
    setBildirim('');
    try {
      const yeni = await jsonIstek<Urun>('/urunler/' + urun.id + '/mevcut', token, 'PATCH', {
        mevcut: !urun.mevcut,
      });
      setBildirim(yeni.ad + (yeni.mevcut ? ' tekrar satışta.' : ' tükendi olarak işaretlendi.'));
      menu.yenile();
    } catch (sorun) {
      setHata(hataMesaji(sorun, 'Ürünün stok durumu değiştirilemedi.'));
    } finally {
      setIslem(null);
    }
  }

  const hazir = Boolean(menu.veri?.length) && !menu.hata;
  const sorgu = arama.trim().toLocaleLowerCase('tr-TR');
  const filtreVar = Boolean(kategoriFiltresi || satisFiltresi || sorgu);
  const kategoriler = (menu.veri ?? [])
    .filter((kategori) => !kategoriFiltresi || String(kategori.id) === kategoriFiltresi)
    .map((kategori) => ({
      ...kategori,
      urunler: kategori.urunler.filter((urun) =>
        urun.ad.toLocaleLowerCase('tr-TR').includes(sorgu)
        && (!satisFiltresi || urun.mevcut === (satisFiltresi === 'satista')),
      ),
    }));
  const gorunenUrunSayisi = kategoriler.reduce((toplam, kategori) => toplam + kategori.urunler.length, 0);
  return (
    <section className="icerik siparis-sayfasi">
      <SayfaBasligi
        baslik="Menü yönetimi"
        personel
        eylem={(
          <>
            <button className="kenarli" type="button" onClick={menu.yenile} disabled={menu.yukleniyor || islem !== null}>
              {menu.yukleniyor ? 'Yenileniyor…' : 'Yenile'}
            </button>
            <button className="birincil personel-baslik-birincil" type="button" onClick={() => formuAc()} disabled={!hazir || menu.yukleniyor || islem !== null}>Ürün ekle</button>
          </>
        )}
      />
      {menu.yukleniyor && !menu.veri && <p className="bildirim" role="status">Menü yükleniyor…</p>}
      {menu.hata && <p className="hata" role="alert">{menu.hata}</p>}
      {!menu.hata && menu.veri?.length === 0 && <BosDurum baslik="Henüz menü kategorisi yok." />}
      {hata && <p className="hata" role="alert">{hata}</p>}
      {bildirim && <p className="siparis-bilgi" role="status">{bildirim}</p>}
      <PersonelFormPenceresi pencere={pencere} baslik={duzenlenen === null ? 'Yeni ürün' : 'Ürünü düzenle'} bekliyor={islem === 'kaydet'}>
        {formHatasi && <p className="hata" role="alert">{formHatasi}</p>}
        <form className="yonetim-formu" onSubmit={kaydet}>
          <fieldset disabled={islem !== null || menu.yukleniyor}>
            <legend className="ekran-okuyucu">Ürün bilgileri</legend>
            <div className="form-alani">
              <label htmlFor="urun-kategori">Kategori</label>
              <select id="urun-kategori" value={form.kategoriId} onChange={(olay) => alanDegistir('kategoriId', olay.target.value)} required>
                <option value="">Kategori seçin</option>
                {menu.veri?.map((kategori) => <option value={kategori.id} key={kategori.id}>{kategori.ad}</option>)}
              </select>
            </div>
            <div className="form-alani">
              <label htmlFor="urun-ad">Ürün adı</label>
              <input id="urun-ad" value={form.ad} onChange={(olay) => alanDegistir('ad', olay.target.value)} required maxLength={120} />
            </div>
            <div className="form-alani">
              <label htmlFor="urun-fiyat">Fiyat (TL)</label>
              <input id="urun-fiyat" value={form.fiyat} onChange={(olay) => alanDegistir('fiyat', olay.target.value)} inputMode="decimal" pattern={FIYAT_DESENI} placeholder="125,50" required />
            </div>
            <div className="form-alani">
              <label htmlFor="urun-aciklama">Açıklama</label>
              <textarea id="urun-aciklama" value={form.aciklama} onChange={(olay) => alanDegistir('aciklama', olay.target.value)} rows={2} required maxLength={500} />
            </div>
            <div className="form-islemleri">
              <button className="birincil" type="submit">{islem === 'kaydet' ? 'Kaydediliyor…' : 'Ürünü kaydet'}</button>
              <button className="kenarli" type="button" onClick={() => pencere.current?.close()}>Vazgeç</button>
            </div>
          </fieldset>
        </form>
      </PersonelFormPenceresi>
      {hazir && (
        <>
          <div className="personel-filtre-kutusu">
            <div className="personel-filtreler menu-yonetim-filtreleri">
              <div className="form-alani">
                <label htmlFor="personel-urun-ara">Ürün ara</label>
                <input id="personel-urun-ara" type="search" value={arama} onChange={(olay) => setArama(olay.target.value)} placeholder="Ürün adı" />
              </div>
              <div className="form-alani">
                <label htmlFor="personel-kategori">Kategori</label>
                <select id="personel-kategori" value={kategoriFiltresi} onChange={(olay) => setKategoriFiltresi(olay.target.value)}>
                  <option value="">Tüm kategoriler</option>
                  {menu.veri?.map((kategori) => <option value={kategori.id} key={kategori.id}>{kategori.ad}</option>)}
                </select>
              </div>
              <div className="form-alani">
                <label htmlFor="personel-satis">Satış durumu</label>
                <select id="personel-satis" value={satisFiltresi} onChange={(olay) => setSatisFiltresi(olay.target.value)}>
                  <option value="">Tüm durumlar</option>
                  <option value="satista">Satışta</option>
                  <option value="tukendi">Tükendi</option>
                </select>
              </div>
            </div>
            <div className="personel-filtre-alt">
              <p role="status">{gorunenUrunSayisi} ürün gösteriliyor</p>
              {filtreVar && <button className="metin-dugmesi" type="button" onClick={() => {
                filtreleriTemizle();
                document.getElementById('personel-urun-ara')?.focus();
              }}>Filtreleri temizle</button>}
            </div>
          </div>
          {filtreVar && gorunenUrunSayisi === 0 && <BosDurum baslik="Filtrelere uygun ürün yok." />}
          <div className="yonetim-kayitlari">
            {kategoriler.filter((kategori) => kategori.urunler.length > 0 || !filtreVar).map((kategori) => (
              <section className="yonetim-kategorisi" key={kategori.id}>
                <h2>{kategori.ad} <span className="personel-adet">{kategori.urunler.length}</span></h2>
                {kategori.urunler.length === 0 && <p className="bildirim">Bu kategoride ürün yok.</p>}
                <div className="urun-yonetim-listesi">
                  {kategori.urunler.map((urun) => {
                    const fotograf = yemekFotografi(urun.ad);
                    return (
                      <article className="siparis-karti urun-yonetim-karti" key={urun.id}>
                        <div className="urun-yonetim-gorsel" aria-hidden="true">
                          {fotograf
                            ? <img src={fotograf} alt="" width={64} height={64} loading="lazy" />
                            : urun.ad.slice(0, 1).toLocaleUpperCase('tr-TR')}
                        </div>
                        <div className="urun-yonetim-icerik">
                          <h3>{urun.ad}</h3>
                          <p>{urun.aciklama}</p>
                        </div>
                        <div className="urun-yonetim-ozet">
                          <strong>{tutariBicimle(urun.fiyatKurus)}</strong>
                          <DurumRozeti ton={urun.mevcut ? 'onay' : 'iptal'}>{urun.mevcut ? 'Satışta' : 'Tükendi'}</DurumRozeti>
                        </div>
                        <div className="form-islemleri urun-yonetim-eylemleri">
                          <button className="kenarli" type="button" disabled={islem !== null || menu.yukleniyor} aria-label={urun.ad + ' düzenle'} onClick={() => formuAc(kategori, urun)}>Düzenle</button>
                          <button className={urun.mevcut ? 'iptal-dugmesi' : 'birincil'} type="button" disabled={islem !== null || menu.yukleniyor} onClick={() => mevcutDurumunuDegistir(urun)}>
                            {islem === urun.id ? 'Güncelleniyor…' : urun.mevcut ? 'Tükendi olarak işaretle' : 'Satışa aç'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
