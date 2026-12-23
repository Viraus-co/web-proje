import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Kategori } from './api';
import { SOFRA_FOTOGRAFI, yemekFotografi } from './menuGorselleri';
import { useOturum } from './oturum';
import { EN_COK_ADET, useSepet } from './sepet';
import { tutariBicimle } from './siparisApi';
import { useApiListesi } from './useApiListesi';

export function MenuSayfasi() {
  const { ekle, kalemler } = useSepet();
  const { kullanici } = useOturum();
  const [bildirim, setBildirim] = useState({ metin: '', sira: 0 });
  const [params, setParams] = useSearchParams();
  const { veri: kategoriler, hata, yukleniyor, yenile } = useApiListesi<Kategori>('/menu');
  const menuBasligi = useRef<HTMLHeadingElement>(null);
  const kategoriCubugu = useRef<HTMLDivElement>(null);
  const kategoriId = params.get('kategori');
  const secili = kategoriler?.find((kategori) => String(kategori.id) === kategoriId);
  const gosterilen = secili ? [secili] : kategoriler;
  const sepetAdetleri = new Map(kalemler.map(({ urun, adet }) => [urun.id, adet]));
  const musteriMenusu = kullanici?.rol !== 'personel';

  function kategoriSec(id?: number) {
    if (kategoriCubugu.current && kategoriCubugu.current.getBoundingClientRect().top <= 1) {
      menuBasligi.current?.scrollIntoView({ block: 'start' });
    }
    setParams(id === undefined ? {} : { kategori: String(id) });
  }

  return (
    <>
      <section className="icerik hero" aria-labelledby="hero-baslik">
        <div className="hero-metin">
          <h1 id="hero-baslik">Taş fırından{' '}<br />sofranıza.</h1>
          <p>Mevsimlik başlangıçlar, taş fırın yemekleri ve ev yapımı tatlılar.</p>
          <div className="hero-baglantilar">
            <a className="dugme hero-menusu" href="#menu-baslik">Menüyü incele</a>
            {musteriMenusu && <Link className="dugme hero-rezervasyon" to="/rezervasyon">Masa ayırt</Link>}
          </div>
        </div>
        <img
          className="hero-fotograf"
          src={SOFRA_FOTOGRAFI}
          alt="Taş fırın tavuğu, fırın patates ve mevsimlik başlangıçlarla hazırlanmış bir sofra"
          width={1280}
          height={720}
          decoding="async"
          fetchPriority="high"
        />
      </section>

      <section className="icerik menu" aria-labelledby="menu-baslik">
        <h2 id="menu-baslik" className="menu-basligi" tabIndex={-1} ref={menuBasligi}>Menü</h2>
        {Boolean(kategoriler?.length) && (
          <div className="menu-ust" ref={kategoriCubugu}>
            <div className="filtreler" role="group" aria-label="Menü kategorileri">
              <button type="button" aria-pressed={!secili} onClick={() => kategoriSec()}>Tümü</button>
              {kategoriler?.map((kategori) => (
                <button
                  type="button"
                  key={kategori.id}
                  aria-pressed={secili?.id === kategori.id}
                  onClick={() => kategoriSec(kategori.id)}
                >
                  {kategori.ad}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="ekran-okuyucu" role="status" aria-live="polite" aria-atomic="true">
          {bildirim.metin && <span key={bildirim.sira}>{bildirim.metin}</span>}
        </div>
        {hata && (
          <div className="menu-bildirimi">
            <p role="alert">Menü yüklenemedi.</p>
            <button type="button" onClick={yenile}>Tekrar dene</button>
          </div>
        )}
        {!kategoriler && yukleniyor && <p role="status">Menü yükleniyor…</p>}
        {kategoriler?.length === 0 && !hata && <p>Menüde henüz ürün yok.</p>}
        {gosterilen?.map((kategori) => (
          <section className="kategori" key={kategori.id}>
            <h3>{kategori.ad}</h3>
            {kategori.urunler.length === 0 && <p>Bu kategoride henüz ürün yok.</p>}
            <ul className="menu-izgara">
              {kategori.urunler.map((urun) => {
                const fotograf = yemekFotografi(urun.ad);
                const adet = sepetAdetleri.get(urun.id) ?? 0;
                const sinirda = adet >= EN_COK_ADET;
                return (
                  <li className={urun.mevcut ? 'menu-karti' : 'menu-karti menu-karti-tukendi'} key={urun.id}>
                    {fotograf && (
                      <div className="menu-kart-gorsel">
                        <img
                          className="menu-kart-fotograf"
                          src={fotograf}
                          alt=""
                          width={720}
                          height={480}
                          loading="lazy"
                          decoding="async"
                        />
                        {!urun.mevcut && <span className="menu-stok-etiketi">Tükendi</span>}
                      </div>
                    )}
                    <div className="menu-kart-icerik">
                      <div className="menu-kart-baslik">
                        <h4>{urun.ad}</h4>
                        <strong>{tutariBicimle(urun.fiyatKurus)}</strong>
                      </div>
                      <p>{urun.aciklama}</p>
                      {!fotograf && !urun.mevcut && <span className="menu-stok-etiketi">Tükendi</span>}
                      {musteriMenusu && urun.mevcut && (
                        <div className="menu-kart-islem">
                          <button
                            type="button"
                            disabled={sinirda}
                            aria-label={urun.ad + ' ürününü sepete ekle'}
                            onClick={() => {
                              ekle(urun);
                              setBildirim((onceki) => ({ metin: urun.ad + ' sepete eklendi.', sira: onceki.sira + 1 }));
                            }}
                          >
                            <span aria-hidden="true">+</span> Sepete ekle
                          </button>
                          {adet > 0 && <span className="menu-kart-adet">Sepette {adet}</span>}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </section>
    </>
  );
}
