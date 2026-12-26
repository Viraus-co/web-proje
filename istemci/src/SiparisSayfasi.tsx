import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { hataMesaji, istek, kimlikBasligi } from './api';
import { useOturum } from './oturum';
import { useCanliSiparis } from './useCanliSiparis';
import { BosDurum, DurumRozeti, IptalOnayi, SayfaBasligi, type RozetTonu } from './sayfaBilesenleri';
import { DURUM_ETIKETI, siparisDurumunuGuncelle, tutariBicimle, type Siparis, type SiparisDurumu } from './siparisApi';

const SONRAKI_DURUM: Partial<Record<SiparisDurumu, SiparisDurumu>> = {
  alindi: 'hazirlaniyor',
  hazirlaniyor: 'hazir',
  hazir: 'teslim',
};
const AKTIF_DURUMLAR = ['alindi', 'hazirlaniyor', 'hazir'] as const;
const ADIMLAR = [...AKTIF_DURUMLAR, 'teslim'] as const;
const MUTFAK_EYLEMLERI: Partial<Record<SiparisDurumu, string>> = {
  hazirlaniyor: 'Hazırlamaya başla',
  hazir: 'Hazır olarak işaretle',
  teslim: 'Teslim edildi olarak işaretle',
};
const ROZET_TONLARI: Record<SiparisDurumu, RozetTonu> = {
  taslak: 'sade',
  alindi: 'uyari',
  hazirlaniyor: 'bilgi',
  hazir: 'onay',
  teslim: 'onay',
  iptal: 'iptal',
};

const BOYUT = 10;
const tarih = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
const saat = new Intl.DateTimeFormat('tr-TR', { timeStyle: 'medium' });

export function SiparisSayfasi({ mutfak = false }: { mutfak?: boolean }) {
  const { token } = useOturum();
  const { state } = useLocation();
  const sonuc = state as { siparisId: number; toplamKurus: number | null } | null;
  const [sayfa, setSayfa] = useState(1);
  const [siparisler, setSiparisler] = useState<Siparis[] | null>(null);
  const [listeHatasi, setListeHatasi] = useState('');
  const [islemHatasi, setIslemHatasi] = useState('');
  const [mutfakFiltresi, setMutfakFiltresi] = useState<typeof AKTIF_DURUMLAR[number] | 'tum'>('tum');
  const [mutfakBildirimi, setMutfakBildirimi] = useState('');
  const mutfakFiltreleri = useRef<HTMLDivElement>(null);
  const [iptalBilgisi, setIptalBilgisi] = useState<number | null>(null);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [sonGuncelleme, setSonGuncelleme] = useState<Date | null>(null);
  const [islenen, setIslenen] = useState<number | null>(null);
  const aktifIstek = useRef<AbortController | null>(null);
  const yol = mutfak ? '/siparisler/aktif' : '/siparisler/benim?sayfa=' + sayfa + '&boyut=' + BOYUT;

  const listeyiYukle = useCallback(async () => {
    if (!token) return;
    aktifIstek.current?.abort();
    const kontrol = new AbortController();
    aktifIstek.current = kontrol;
    setYenileniyor(true);
    try {
      const liste = await istek<Siparis[]>(yol, {
        signal: kontrol.signal, headers: kimlikBasligi(token),
      });
      if (kontrol.signal.aborted) return;
      setSiparisler(liste);
      setSonGuncelleme(new Date());
      setListeHatasi('');
    } catch (sorun) {
      if (kontrol.signal.aborted) return;
      setListeHatasi(hataMesaji(sorun, 'Siparişler yüklenemedi.'));
    } finally {
      if (!kontrol.signal.aborted) setYenileniyor(false);
    }
  }, [token, yol]);

  const canli = useCanliSiparis(token, listeyiYukle);

  useEffect(() => {
    void listeyiYukle();
    const zamanlayici = window.setInterval(listeyiYukle, 15_000);
    return () => {
      window.clearInterval(zamanlayici);
      aktifIstek.current?.abort();
    };
  }, [listeyiYukle]);

  function sayfayiDegistir(yeniSayfa: number) {
    aktifIstek.current?.abort();
    setSiparisler(null);
    setListeHatasi('');
    setIslemHatasi('');
    setIptalBilgisi(null);
    setSayfa(yeniSayfa);
  }

  async function durumuDegistir(id: number, durum: SiparisDurumu, tetikleyici?: HTMLButtonElement) {
    if (!token || islenen !== null) return;
    setIslenen(id);
    setIslemHatasi('');
    setIptalBilgisi(null);
    setMutfakBildirimi('');
    try {
      const yeni = await siparisDurumunuGuncelle(token, id, durum);
      aktifIstek.current?.abort();
      setSiparisler((onceki) => onceki?.flatMap((siparis) => {
        if (siparis.id !== id) return [siparis];
        return mutfak && yeni.durum === 'teslim' ? [] : [yeni];
      }) ?? null);
      if (durum === 'iptal') setIptalBilgisi(id);
      if (mutfak) {
        setMutfakBildirimi('#' + id + ' numaralı sipariş · ' + DURUM_ETIKETI[yeni.durum]);
        const odakIslemde = document.activeElement === tetikleyici || document.activeElement === document.body;
        if (odakIslemde && (yeni.durum === 'teslim' || (mutfakFiltresi !== 'tum' && yeni.durum !== mutfakFiltresi))) {
          mutfakFiltreleri.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();
        }
      }
    } catch (sorun) {
      setIslemHatasi(hataMesaji(sorun, 'Siparişin durumu güncellenemedi.'));
    } finally {
      setIslenen(null);
      void listeyiYukle();
    }
  }

  const gorunenSiparisler = mutfak && mutfakFiltresi !== 'tum'
    ? siparisler?.filter((siparis) => siparis.durum === mutfakFiltresi)
    : siparisler;

  return (
    <section className="icerik siparis-sayfasi">
      <SayfaBasligi
        baslik={mutfak ? 'Mutfak' : 'Siparişlerim'}
        aciklama={mutfak ? 'Aktif siparişler en eskiden yeniye sıralanır.' : undefined}
        personel={mutfak}
        eylem={(
          <>
            <span className="siparis-baglanti" role="status">
              {canli ? 'Canlı takip açık' : '15 saniyede bir yenileniyor'}
            </span>
            {mutfak && sonGuncelleme && (
              <span className="liste-guncelleme">
                Son güncelleme <time dateTime={sonGuncelleme.toISOString()}>{saat.format(sonGuncelleme)}</time>
              </span>
            )}
            <button type="button" className="kenarli" disabled={yenileniyor} onClick={listeyiYukle}>
              {yenileniyor ? 'Yenileniyor…' : 'Yenile'}
            </button>
          </>
        )}
      />
      {iptalBilgisi !== null && <p className="siparis-bilgi" role="status">#{iptalBilgisi} numaralı sipariş iptal edildi.</p>}
      {sonuc && !mutfak && iptalBilgisi === null && !siparisler?.some((siparis) => siparis.id === sonuc.siparisId && siparis.durum !== 'alindi') && (
        <p className="siparis-bilgi" role="status">
          #{sonuc.siparisId} numaralı sipariş alındı
          {sonuc.toplamKurus !== null && <> · {tutariBicimle(sonuc.toplamKurus)}</>}.
        </p>
      )}
      {mutfak && siparisler && (
        <div className="mutfak-filtreleri" role="group" aria-label="Sipariş durumuna göre filtrele" ref={mutfakFiltreleri}>
          {(['tum', ...AKTIF_DURUMLAR] as const).map((durum) => (
            <button
              key={durum}
              type="button"
              className={durum === 'tum' ? 'mutfak-filtre' : 'mutfak-filtre mutfak-' + durum}
              aria-pressed={mutfakFiltresi === durum}
              onClick={() => setMutfakFiltresi(durum)}
            >
              <span>{durum === 'tum' ? 'Tüm aktif siparişler' : DURUM_ETIKETI[durum]}</span>
              <strong>{durum === 'tum' ? siparisler.length : siparisler.filter((siparis) => siparis.durum === durum).length}</strong>
            </button>
          ))}
        </div>
      )}
      {mutfakBildirimi && <p className="siparis-bilgi" role="status">{mutfakBildirimi}</p>}
      {listeHatasi && <p className="hata" role="alert">{listeHatasi}</p>}
      {islemHatasi && <p className="hata" role="alert">{islemHatasi}</p>}
      {!siparisler && !listeHatasi && <p className="bildirim" role="status">Siparişler yükleniyor…</p>}
      {siparisler?.length === 0 && (
        <>
          {mutfak && <BosDurum baslik="Aktif sipariş yok." />}
          {!mutfak && sayfa > 1 && <BosDurum baslik="Bu sayfada sipariş yok." />}
          {!mutfak && sayfa === 1 && (
            <BosDurum baslik="Henüz sipariş yok.">
              <Link to="/" className="dugme birincil">Menüyü inceleyin</Link>
            </BosDurum>
          )}
        </>
      )}
      {mutfak && Boolean(siparisler?.length) && gorunenSiparisler?.length === 0 && (
        <BosDurum baslik="Bu durumda sipariş yok.">
          <button type="button" className="kenarli" onClick={() => {
            setMutfakFiltresi('tum');
            mutfakFiltreleri.current?.querySelector('button')?.focus();
          }}>Tüm aktif siparişleri göster</button>
        </BosDurum>
      )}
      {Boolean(gorunenSiparisler?.length) && (
        <div className={mutfak ? 'siparis-listesi mutfak-listesi' : 'siparis-listesi'}>
          {gorunenSiparisler?.map((siparis) => {
            const devam = mutfak ? SONRAKI_DURUM[siparis.durum] : siparis.durum === 'alindi' ? 'iptal' : undefined;
            const adim = ADIMLAR.findIndex((durum) => durum === siparis.durum);
            return (
              <article className={mutfak ? 'siparis-karti kayit-karti mutfak-' + siparis.durum : 'siparis-karti kayit-karti'} key={siparis.id}>
                <div className="siparis-baslik">
                  <div>
                    <h2>Sipariş <span>#{siparis.id}</span></h2>
                    <time dateTime={siparis.olusturmaZamani}>{tarih.format(new Date(siparis.olusturmaZamani))}</time>
                  </div>
                  <DurumRozeti ton={ROZET_TONLARI[siparis.durum]}>{DURUM_ETIKETI[siparis.durum]}</DurumRozeti>
                </div>
                {!mutfak && adim >= 0 && (
                  <div className="siparis-adimlari" aria-hidden="true">
                    {ADIMLAR.map((durum, index) => <span key={durum} className={index <= adim ? 'tamamlanan-adim' : undefined} />)}
                  </div>
                )}
                <ul className="siparis-kalemleri">
                  {siparis.kalemler.map((kalem) => (
                    <li key={kalem.id}>
                      <span className="siparis-kalem-adi"><strong className="kalem-adedi">{kalem.adet} ×</strong> <span>{kalem.urunAdi}</span></span>
                      {kalem.birimFiyatKurus !== null && <span>{tutariBicimle(kalem.adet * kalem.birimFiyatKurus)}</span>}
                    </li>
                  ))}
                </ul>
                <div className="kayit-karti-alt">
                  {siparis.toplamKurus !== null && (
                    <div className="kayit-toplam"><span>Toplam</span><strong>{tutariBicimle(siparis.toplamKurus)}</strong></div>
                  )}
                  {devam === 'iptal' ? (
                    <IptalOnayi
                      etiket="Siparişi iptal et"
                      baslik="Siparişi iptal et"
                      aciklama={'#' + siparis.id + ' numaralı sipariş iptal edilecek.'}
                      engelli={islenen !== null}
                      isleniyor={islenen === siparis.id}
                      onayla={() => durumuDegistir(siparis.id, 'iptal')}
                    />
                  ) : devam && (
                    <button className="birincil" disabled={islenen !== null} onClick={(olay) => durumuDegistir(siparis.id, devam, olay.currentTarget)}>
                      {islenen === siparis.id ? 'İşleniyor…' : MUTFAK_EYLEMLERI[devam]}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {!mutfak && (sayfa > 1 || siparisler?.length === BOYUT) && (
        <nav className="siparis-sayfalama" aria-label="Sipariş sayfaları">
          <button disabled={sayfa === 1 || islenen !== null} onClick={() => sayfayiDegistir(sayfa - 1)}>Önceki</button>
          <span>Sayfa {sayfa}</span>
          <button disabled={siparisler?.length !== BOYUT || islenen !== null} onClick={() => sayfayiDegistir(sayfa + 1)}>Sonraki</button>
        </nav>
      )}
    </section>
  );
}
