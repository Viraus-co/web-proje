import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useOturum } from './oturum';
import { tarihiBicimle, type Rezervasyon } from './rezervasyonApi';
import { DurumRozeti, type RozetTonu } from './sayfaBilesenleri';
import { useSepet } from './sepet';
import { DURUM_ETIKETI, tutariBicimle, type Siparis, type SiparisDurumu } from './siparisApi';
import { useApiListesi } from './useApiListesi';

const SIPARIS_TONLARI: Partial<Record<SiparisDurumu, RozetTonu>> = {
  alindi: 'uyari',
  hazirlaniyor: 'bilgi',
  hazir: 'onay',
};

function OzetIcerigi({ yukleniyor, hata, yenile, children }: {
  yukleniyor: boolean;
  hata: string;
  yenile: () => void;
  children: ReactNode;
}) {
  if (yukleniyor) return <p className="hesap-ozet-metin" role="status">Yükleniyor…</p>;
  if (hata) {
    return (
      <div className="liste-hatasi">
        <p className="hata" role="alert">{hata}</p>
        <button className="kenarli" type="button" onClick={yenile}>Tekrar dene</button>
      </div>
    );
  }
  return children;
}

function rezervasyonZamani(rezervasyon: Rezervasyon) {
  return rezervasyon.tarih + 'T' + rezervasyon.saatDilimi + ':00+03:00';
}

export function MusteriHesapOzeti() {
  const { token } = useOturum();
  const sepet = useSepet();
  const siparisler = useApiListesi<Siparis>(
    token ? '/siparisler/benim?aktif=true&boyut=1' : null, token ?? undefined,
  );
  const rezervasyonlar = useApiListesi<Rezervasyon>(
    token ? '/rezervasyonlar/benim' : null, token ?? undefined,
  );
  const siparis = siparisler.veri?.[0];
  const simdi = Date.now();
  const rezervasyon = rezervasyonlar.veri?.filter((kayit) =>
    kayit.durum === 'aktif' && Date.parse(rezervasyonZamani(kayit)) >= simdi,
  ).at(-1);

  return (
    <div className="hesap-ozet-izgarasi">
      <section className="hesap-ozet-karti" aria-labelledby="hesap-aktif-siparis">
        <h2 id="hesap-aktif-siparis">Aktif sipariş</h2>
        <OzetIcerigi {...siparisler}>
          {siparis ? (
            <>
              <div className="hesap-ozet-satiri">
                <strong>Sipariş #{siparis.id}</strong>
                <DurumRozeti ton={SIPARIS_TONLARI[siparis.durum]}>{DURUM_ETIKETI[siparis.durum]}</DurumRozeti>
              </div>
              {siparis.toplamKurus !== null && (
                <p className="hesap-ozet-metin">Toplam <strong>{tutariBicimle(siparis.toplamKurus)}</strong></p>
              )}
            </>
          ) : <p className="hesap-ozet-metin">Şu anda aktif siparişiniz yok.</p>}
        </OzetIcerigi>
        <div className="hesap-ozet-eylem">
          <Link className="dugme kenarli" to="/siparislerim">Siparişlerime git</Link>
        </div>
      </section>

      <section className="hesap-ozet-karti" aria-labelledby="hesap-yaklasan-rezervasyon">
        <h2 id="hesap-yaklasan-rezervasyon">Yaklaşan rezervasyon</h2>
        <OzetIcerigi {...rezervasyonlar}>
          {rezervasyon ? (
            <>
              <time className="hesap-ozet-tarih" dateTime={rezervasyonZamani(rezervasyon)}>
                {tarihiBicimle(rezervasyon.tarih)} · {rezervasyon.saatDilimi}
              </time>
              <p className="hesap-ozet-metin">
                Masa {rezervasyon.masa.no} · {rezervasyon.masa.bolum} · {rezervasyon.kisiSayisi} kişi
              </p>
            </>
          ) : <p className="hesap-ozet-metin">Yaklaşan rezervasyonunuz yok.</p>}
        </OzetIcerigi>
        <div className="hesap-ozet-eylem">
          {!rezervasyon && !rezervasyonlar.yukleniyor && !rezervasyonlar.hata && (
            <Link className="dugme birincil" to="/rezervasyon">Masa ayırt</Link>
          )}
          <Link className="dugme kenarli" to="/rezervasyonlarim">Rezervasyonlarıma git</Link>
        </div>
      </section>

      <section className="hesap-ozet-karti hesap-sepet-karti" aria-labelledby="hesap-sepet">
        <div>
          <h2 id="hesap-sepet">Sepet</h2>
          <p className="hesap-ozet-metin">
            {sepet.adet > 0 ? <>{sepet.adet} ürün · <strong>{tutariBicimle(sepet.toplamKurus)}</strong></> : 'Sepetiniz boş.'}
          </p>
        </div>
        <Link className="dugme kenarli" to={sepet.adet > 0 ? '/sepet' : '/'}>
          {sepet.adet > 0 ? 'Sepete git' : 'Menüyü incele'}
        </Link>
      </section>
    </div>
  );
}
