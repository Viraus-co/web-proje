import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { hataMesaji } from './api';
import { yemekFotografi } from './menuGorselleri';
import { BosDurum, SayfaBasligi } from './sayfaBilesenleri';
import { useOturum } from './oturum';
import { EN_COK_ADET, useSepet } from './sepet';
import { siparisVer, tutariBicimle } from './siparisApi';

export function SepetSayfasi() {
  const { kullanici, token, yukleniyor } = useOturum();
  const { kalemler, adet, toplamKurus, adetDegistir, temizle } = useSepet();
  const [bekliyor, setBekliyor] = useState(false);
  const [hata, setHata] = useState('');
  const gonderiliyor = useRef(false);
  const yonlendir = useNavigate();

  async function siparisiGonder() {
    if (!token || !kullanici || !kalemler.length || gonderiliyor.current) return;
    gonderiliyor.current = true;
    setHata('');
    setBekliyor(true);
    try {
      const siparis = await siparisVer(kullanici.id, token, kalemler);
      temizle();
      yonlendir('/siparislerim', { state: { siparisId: siparis.id, toplamKurus: siparis.toplamKurus } });
    } catch (sorun) {
      setHata(hataMesaji(sorun, 'Sipariş doğrulanamadı. Bağlantıyı kontrol edip tekrar deneyin.'));
    } finally {
      setBekliyor(false);
      gonderiliyor.current = false;
    }
  }

  const dolu = kalemler.length > 0;
  return (
    <section className="icerik siparis-sayfasi">
      <SayfaBasligi
        baslik="Sepet"
        eylem={dolu && <Link className="dugme kenarli" to="/">Alışverişe devam et</Link>}
      />
      {dolu ? (
        <div className="sepet-duzeni">
          <ul className="sepet-listesi" aria-label="Sepetteki ürünler">
            {kalemler.map(({ urun, adet }) => {
              const fotograf = yemekFotografi(urun.ad);
              return (
                <li className="sepet-kalemi" key={urun.id}>
                  {fotograf && <img src={fotograf} alt="" width={120} height={90} loading="lazy" />}
                  <div className="sepet-kalem-icerik">
                    <h2>{urun.ad}</h2>
                    <p>{tutariBicimle(urun.fiyatKurus)} / adet</p>
                    <div className="adet-kontrolleri" role="group" aria-label={urun.ad + ' adedi'}>
                      <button disabled={bekliyor || adet === 1} onClick={() => adetDegistir(urun.id, adet - 1)} aria-label={urun.ad + ' adedini azalt'}>−</button>
                      <span>{adet}</span>
                      <button disabled={bekliyor || adet === EN_COK_ADET} onClick={() => adetDegistir(urun.id, adet + 1)} aria-label={urun.ad + ' adedini artır'}>+</button>
                      <button className="metin-dugmesi" disabled={bekliyor} onClick={() => adetDegistir(urun.id, 0)} aria-label={urun.ad + ' ürününü çıkar'}>Çıkar</button>
                    </div>
                  </div>
                  <strong className="sepet-kalem-tutari">{tutariBicimle(urun.fiyatKurus * adet)}</strong>
                </li>
              );
            })}
          </ul>
          <aside className="sepet-ozet" aria-labelledby="sepet-ozeti-baslik">
            <h2 id="sepet-ozeti-baslik">Sipariş özeti</h2>
            <dl>
              <div><dt>Ürün adedi</dt><dd>{adet}</dd></div>
              <div className="sepet-toplam"><dt>Tahmini toplam</dt><dd>{tutariBicimle(toplamKurus)}</dd></div>
            </dl>
            {hata && <p role="alert" className="hata">{hata}</p>}
            {yukleniyor && <p role="status">Oturum kontrol ediliyor…</p>}
            {!yukleniyor && !kullanici && (
              <Link className="dugme birincil" to="/giris?donus=sepet">Sipariş için giriş yap</Link>
            )}
            {kullanici?.rol === 'musteri' && (
              <button className="birincil" disabled={bekliyor} onClick={siparisiGonder}>
                {bekliyor ? 'Sipariş gönderiliyor…' : 'Siparişi ver'}
              </button>
            )}
            {kullanici?.rol === 'personel' && <p>Sipariş vermek için müşteri hesabı kullanın.</p>}
          </aside>
        </div>
      ) : (
        <BosDurum baslik="Sepetiniz boş" aciklama="Sipariş vermek için menüden ürün ekleyin.">
          <Link className="dugme birincil" to="/">Menüyü inceleyin</Link>
        </BosDurum>
      )}
    </section>
  );
}
