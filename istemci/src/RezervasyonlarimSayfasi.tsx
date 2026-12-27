import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { hataMesaji, jsonIstek } from './api';
import { useApiListesi } from './useApiListesi';
import { useOturum } from './oturum';
import { BosDurum, DurumRozeti, IptalOnayi, SayfaBasligi } from './sayfaBilesenleri';
import { DURUM_ETIKETI, DURUM_TONU, rezervasyonDurumu, tarihiBicimle, useRezervasyonSaati, type Rezervasyon } from './rezervasyonApi';

export function RezervasyonlarimSayfasi() {
  const { token } = useOturum();
  const { state } = useLocation();
  const sonuc = state as { rezervasyonId: number } | null;
  const [islem, setIslem] = useState<number | null>(null);
  const [hata, setHata] = useState('');
  const [iptalEdilenler, setIptalEdilenler] = useState<number[]>([]);
  const simdi = useRezervasyonSaati();
  const sonIptal = iptalEdilenler.at(-1);
  const liste = useApiListesi<Rezervasyon>(token ? '/rezervasyonlar/benim' : null, token ?? undefined);

  async function iptalEt(id: number) {
    if (!token || islem !== null) return;
    setIslem(id);
    setHata('');
    try {
      await jsonIstek<void>('/rezervasyonlar/' + id, token, 'DELETE');
      setIptalEdilenler((onceki) => [...onceki, id]);
      liste.yenile();
    } catch (sorun) {
      setHata(hataMesaji(sorun, 'Rezervasyon iptal edilemedi.'));
    } finally {
      setIslem(null);
    }
  }

  return (
    <section className="icerik siparis-sayfasi">
      <SayfaBasligi baslik="Rezervasyonlarım" eylem={<Link className="dugme birincil" to="/rezervasyon">Masa ayırt</Link>} />
      {sonIptal !== undefined && !hata && (
        <p className="siparis-bilgi" role="status">#{sonIptal} numaralı rezervasyon iptal edildi. Seçtiğiniz saat için masa serbest bırakıldı.</p>
      )}
      {sonuc && sonIptal === undefined && liste.veri?.some((rezervasyon) => rezervasyon.id === sonuc.rezervasyonId && rezervasyonDurumu(rezervasyon, simdi) === 'aktif') && (
        <p className="siparis-bilgi" role="status">#{sonuc.rezervasyonId} numaralı rezervasyon kaydedildi.</p>
      )}
      {hata && <p className="hata" role="alert">{hata}</p>}
      {liste.yukleniyor && !liste.veri && <p className="bildirim" role="status">Rezervasyonlar yükleniyor…</p>}
      {liste.hata && (
        <div className="liste-hatasi">
          <p className="hata" role="alert">{liste.hata}</p>
          <button onClick={liste.yenile}>Tekrar dene</button>
        </div>
      )}
      {!liste.hata && liste.veri?.length === 0 && <BosDurum baslik="Henüz rezervasyonunuz yok." />}
      {Boolean(liste.veri?.length) && (
        <div className="siparis-listesi">
          {liste.veri?.map((rezervasyon) => {
            const durum = iptalEdilenler.includes(rezervasyon.id) ? 'iptal' : rezervasyonDurumu(rezervasyon, simdi);
            return (
              <article className="siparis-karti rezervasyon-karti" key={rezervasyon.id}>
                <div className="siparis-baslik">
                  <h2>Masa {rezervasyon.masa.no}</h2>
                  <DurumRozeti ton={DURUM_TONU[durum]}>{DURUM_ETIKETI[durum]}</DurumRozeti>
                </div>
                <dl className="rezervasyon-bilgi">
                  <div><dt>Tarih ve saat</dt><dd>{tarihiBicimle(rezervasyon.tarih)} · {rezervasyon.saatDilimi}</dd></div>
                  <div><dt>Bölüm</dt><dd>{rezervasyon.masa.bolum}</dd></div>
                  <div><dt>Kişi sayısı</dt><dd>{rezervasyon.kisiSayisi} kişi</dd></div>
                </dl>
                {durum === 'aktif' && (
                  <div className="kayit-karti-alt">
                    <IptalOnayi
                      etiket="Rezervasyonu iptal et"
                      baslik="Rezervasyonu iptal et"
                      aciklama={'#' + rezervasyon.id + ' numaralı rezervasyon iptal edilecek ve masa yeniden müsait olacak.'}
                      engelli={islem !== null}
                      isleniyor={islem === rezervasyon.id}
                      onayla={() => iptalEt(rezervasyon.id)}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
