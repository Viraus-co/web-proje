import { useRef, useState, type FormEvent } from 'react';
import { hataMesaji, jsonIstek } from './api';
import { useApiListesi } from './useApiListesi';
import { useOturum } from './oturum';
import { BosDurum, DurumRozeti, PersonelFormPenceresi, SayfaBasligi } from './sayfaBilesenleri';
import {
  bugununTarihi, DURUM_ETIKETI, DURUM_TONU, EN_COK_KISI, rezervasyonDurumu, SAAT_DILIMLERI, useRezervasyonSaati,
  type Masa, type PersonelRezervasyonu,
} from './rezervasyonApi';

export function PersonelRezervasyonSayfasi() {
  const { token } = useOturum();
  const [tarih, setTarih] = useState(bugununTarihi);
  const [saatFiltresi, setSaatFiltresi] = useState('');
  const [durumFiltresi, setDurumFiltresi] = useState('');
  const [masano, setMasano] = useState('');
  const [kapasite, setKapasite] = useState('');
  const [bolum, setBolum] = useState('');
  const [duzenlenen, setDuzenlenen] = useState<Masa | null>(null);
  const [bekliyor, setBekliyor] = useState(false);
  const [hata, setHata] = useState('');
  const [bildirim, setBildirim] = useState('');
  const pencere = useRef<HTMLDialogElement>(null);
  const masalar = useApiListesi<Masa>(token ? '/masalar' : null, token ?? undefined);
  const rezervasyonlar = useApiListesi<PersonelRezervasyonu>(
    token && tarih ? '/rezervasyonlar?tarih=' + encodeURIComponent(tarih) : null, token ?? undefined,
  );

  function formuAc(masa: Masa | null) {
    setDuzenlenen(masa);
    setMasano(masa ? String(masa.no) : '');
    setKapasite(masa ? String(masa.kapasite) : '');
    setBolum(masa?.bolum ?? '');
    setHata('');
    setBildirim('');
    pencere.current?.showModal();
  }

  async function kaydet(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault();
    if (!token || bekliyor) return;
    setHata('');
    setBildirim('');
    setBekliyor(true);
    const ayar = { kapasite: Number(kapasite), bolum: bolum.trim() };
    try {
      const masa = duzenlenen
        ? await jsonIstek<Masa>('/masalar/' + duzenlenen.id, token, 'PUT', ayar)
        : await jsonIstek<Masa>('/masalar', token, 'POST', { ...ayar, no: Number(masano) });
      pencere.current?.close();
      setBildirim('Masa ' + masa.no + ' kaydedildi.');
      masalar.yenile();
      rezervasyonlar.yenile();
    } catch (sorun) {
      setHata(hataMesaji(sorun, 'Masa kaydedilemedi. Lütfen tekrar deneyin.'));
    } finally {
      setBekliyor(false);
    }
  }

  const simdi = useRezervasyonSaati();
  const gununRezervasyonlari = (rezervasyonlar.veri ?? []).map((kayit) => ({
    ...kayit, durum: rezervasyonDurumu(kayit, simdi),
  }));
  const aktifler = gununRezervasyonlari.filter((rezervasyon) => rezervasyon.durum === 'aktif');
  const aktifMisafirSayisi = aktifler.reduce((toplam, rezervasyon) => toplam + rezervasyon.kisiSayisi, 0);
  const gorunenRezervasyonlar = gununRezervasyonlari.filter((rezervasyon) =>
    (!saatFiltresi || rezervasyon.saatDilimi === saatFiltresi)
    && (!durumFiltresi || rezervasyon.durum === durumFiltresi),
  );

  return (
    <section className="icerik siparis-sayfasi">
      <SayfaBasligi
        baslik="Masa yönetimi"
        personel
        eylem={<button className="birincil personel-baslik-birincil" type="button" disabled={bekliyor} onClick={() => formuAc(null)}>Masa ekle</button>}
      />
      <section className="gunluk-panel" aria-labelledby="gunluk-baslik">
        <div className="alt-baslik">
          <h2 id="gunluk-baslik">Günlük rezervasyonlar</h2>
          <div className="gunluk-araclar">
            <button className="kenarli" type="button" onClick={() => setTarih(bugununTarihi())}>Bugün</button>
            <button className="kenarli" type="button" onClick={rezervasyonlar.yenile} disabled={!tarih || rezervasyonlar.yukleniyor}>
              {rezervasyonlar.yukleniyor ? 'Yenileniyor…' : 'Yenile'}
            </button>
          </div>
        </div>
        <div className="personel-filtreler gunluk-filtreler">
          <div className="form-alani">
            <label htmlFor="gunluk-tarih">Rezervasyon tarihi</label>
            <input id="gunluk-tarih" type="date" value={tarih} onChange={(olay) => setTarih(olay.target.value)} />
          </div>
          <div className="form-alani">
            <label htmlFor="gunluk-saat">Saat dilimi</label>
            <select id="gunluk-saat" value={saatFiltresi} onChange={(olay) => setSaatFiltresi(olay.target.value)}>
              <option value="">Tüm saatler</option>
              {SAAT_DILIMLERI.map((saat) => <option key={saat}>{saat}</option>)}
            </select>
          </div>
          <div className="form-alani">
            <label htmlFor="gunluk-durum">Rezervasyon durumu</label>
            <select id="gunluk-durum" value={durumFiltresi} onChange={(olay) => setDurumFiltresi(olay.target.value)}>
              <option value="">Tüm durumlar</option>
              <option value="aktif">Aktif</option>
              <option value="gecmis">Saati geçti</option>
              <option value="iptal">İptal edildi</option>
            </select>
          </div>
        </div>
        {rezervasyonlar.veri && !rezervasyonlar.hata && (
          <dl className="gunluk-sayilar" aria-label="Seçilen günün özeti">
            <div><dt>Aktif rezervasyon</dt><dd>{aktifler.length}</dd></div>
            <div><dt>Beklenen misafir</dt><dd>{aktifMisafirSayisi}</dd></div>
            <div><dt>Saati geçti</dt><dd>{gununRezervasyonlari.filter((r) => r.durum === 'gecmis').length}</dd></div>
            <div><dt>İptal edilen</dt><dd>{gununRezervasyonlari.filter((r) => r.durum === 'iptal').length}</dd></div>
          </dl>
        )}
        {!tarih && <p className="bildirim">Rezervasyonları görmek için tarih seçin.</p>}
        {rezervasyonlar.yukleniyor && !rezervasyonlar.veri && <p className="bildirim" role="status">Rezervasyonlar yükleniyor…</p>}
        {rezervasyonlar.hata && <p className="hata" role="alert">{rezervasyonlar.hata}</p>}
        {!rezervasyonlar.hata && rezervasyonlar.veri?.length === 0 && <BosDurum baslik="Bu tarihte rezervasyon yok." />}
        {gununRezervasyonlari.length > 0 && gorunenRezervasyonlar.length === 0 && (
          <BosDurum baslik="Filtrelere uygun rezervasyon yok." />
        )}
        {gorunenRezervasyonlar.length > 0 && (
          <table className="gunluk-tablo" role="table">
            <caption className="ekran-okuyucu">Seçilen tarihin rezervasyonları</caption>
            <thead role="rowgroup"><tr role="row"><th scope="col">Masa</th><th scope="col">Müşteri</th><th scope="col">Kişi</th><th scope="col">Durum</th></tr></thead>
            {SAAT_DILIMLERI.map((saat) => {
              const kayitlar = gorunenRezervasyonlar.filter((rezervasyon) => rezervasyon.saatDilimi === saat);
              if (kayitlar.length === 0) return null;
              const aktifKayitlar = kayitlar.filter((rezervasyon) => rezervasyon.durum === 'aktif');
              const kisiSayisi = aktifKayitlar.reduce((toplam, rezervasyon) => toplam + rezervasyon.kisiSayisi, 0);
              return (
                <tbody role="rowgroup" key={saat}>
                  <tr role="row" className="gunluk-saat-grubu">
                    <th scope="rowgroup" colSpan={4}>
                      <div className="gunluk-saat-basligi">
                        <time dateTime={saat}>{saat}</time>
                        <span>{aktifKayitlar.length > 0
                          ? aktifKayitlar.length + ' aktif · ' + kisiSayisi + ' kişi'
                          : kayitlar.length + ' kayıt'}</span>
                      </div>
                    </th>
                  </tr>
                  {kayitlar.map((rezervasyon) => (
                    <tr role="row" className="gunluk-rezervasyon-satiri" key={rezervasyon.id}>
                      <td role="cell"><span className="dar-tablo-etiketi" aria-hidden="true">Masa</span><span><strong>Masa {rezervasyon.masa.no}</strong> · {rezervasyon.masa.bolum}</span></td>
                      <td role="cell"><span className="dar-tablo-etiketi" aria-hidden="true">Müşteri</span><span>{rezervasyon.kullaniciAdi}</span></td>
                      <td role="cell"><span className="dar-tablo-etiketi" aria-hidden="true">Kişi</span><span>{rezervasyon.kisiSayisi}</span></td>
                      <td role="cell">
                        <span className="dar-tablo-etiketi" aria-hidden="true">Durum</span>
                        <DurumRozeti ton={DURUM_TONU[rezervasyon.durum]}>
                          {DURUM_ETIKETI[rezervasyon.durum]}
                        </DurumRozeti>
                      </td>
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        )}
      </section>

      <section className="rezervasyon-bolumu" aria-labelledby="masalar-baslik">
        <div className="alt-baslik">
          <h2 id="masalar-baslik">Masalar</h2>
          {masalar.veri && !masalar.hata && <span className="personel-adet">{masalar.veri.length} masa</span>}
        </div>
        {bildirim && <p className="siparis-bilgi" role="status">{bildirim}</p>}
        <PersonelFormPenceresi pencere={pencere} baslik={duzenlenen ? 'Masa ' + duzenlenen.no + ' düzenle' : 'Yeni masa'} bekliyor={bekliyor}>
          {hata && <p className="hata" role="alert">{hata}</p>}
          <form onSubmit={kaydet} className="yonetim-formu">
            <fieldset disabled={bekliyor}>
              <legend className="ekran-okuyucu">Masa bilgileri</legend>
              <div className="form-alani">
                <label htmlFor="masa-numarasi">Masa numarası</label>
                <input id="masa-numarasi" type="number" min="1" max="9999" value={masano} onChange={(olay) => setMasano(olay.target.value)} readOnly={duzenlenen !== null} required />
              </div>
              <div className="form-alani">
                <label htmlFor="masa-kapasite">Kapasite</label>
                <input id="masa-kapasite" type="number" min="1" max={EN_COK_KISI} value={kapasite} onChange={(olay) => setKapasite(olay.target.value)} required />
              </div>
              <div className="form-alani">
                <label htmlFor="masa-bolum">Bölüm</label>
                <input id="masa-bolum" value={bolum} onChange={(olay) => setBolum(olay.target.value)} maxLength={64} required />
              </div>
              <div className="form-islemleri">
                <button className="birincil" type="submit">{bekliyor ? 'Kaydediliyor…' : 'Masayı kaydet'}</button>
                <button type="button" className="kenarli" onClick={() => pencere.current?.close()}>Vazgeç</button>
              </div>
            </fieldset>
          </form>
        </PersonelFormPenceresi>
        <div className="yonetim-kayitlari">
          {masalar.yukleniyor && !masalar.veri && <p className="bildirim" role="status">Masalar yükleniyor…</p>}
          {masalar.hata && <div className="liste-hatasi"><p role="alert" className="hata">{masalar.hata}</p><button onClick={masalar.yenile}>Tekrar dene</button></div>}
          {!masalar.hata && masalar.veri?.length === 0 && <BosDurum baslik="Henüz masa tanımlanmadı." />}
          {Boolean(masalar.veri?.length) && (
            <div className="masa-izgarasi">
              {masalar.veri?.map((masa) => (
                <article className="siparis-karti masa-karti" key={masa.id}>
                  <h3>Masa {masa.no}</h3>
                  <p>{masa.bolum} · {masa.kapasite} kişilik</p>
                  <button className="kenarli" disabled={bekliyor} aria-label={'Masa ' + masa.no + ' düzenle'} onClick={() => formuAc(masa)}>Düzenle</button>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </section>
  );
}
