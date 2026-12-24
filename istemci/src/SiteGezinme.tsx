import { useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { useOturum } from './oturum';
import { useSepet } from './sepet';

export function SiteGezinme({ personelPaneli }: { personelPaneli: boolean }) {
  const { kullanici, yukleniyor, cikis } = useOturum();
  const { adet } = useSepet();
  const { key } = useLocation();
  const yonlendir = useNavigate();
  const [acikKonum, setAcikKonum] = useState<string | null>(null);
  const menuDugmesi = useRef<HTMLButtonElement>(null);
  const acik = acikKonum === key;
  const personel = kullanici?.rol === 'personel';
  const kapat = () => setAcikKonum(null);

  return (
    <header className={personelPaneli ? 'site-ust personel-site-ust' : 'site-ust'}>
      <nav className="icerik ust-menu" aria-label="Ana menü" onKeyDown={(olay) => {
        if (olay.key === 'Escape' && acik && menuDugmesi.current?.getClientRects().length) {
          kapat();
          menuDugmesi.current.focus();
        }
      }}>
        <Link className="marka" to="/" onClick={kapat}>
          <span className="marka-isareti" aria-hidden="true"><span className="personel-simge simge-mutfak" /></span>
          Fırın &amp; Sofra
        </Link>
        <button
          ref={menuDugmesi}
          className="site-menu-dugmesi"
          type="button"
          aria-expanded={acik}
          aria-controls="site-menu-baglantilari"
          aria-label={acik ? 'Gezinme menüsünü kapat' : 'Gezinme menüsünü aç'}
          onClick={() => setAcikKonum(acik ? null : key)}
        >
          <span aria-hidden="true" />
        </button>
        <div id="site-menu-baglantilari" className="ust-acilir" data-acik={acik}>
          <div className="ust-baglantilar">
            {personel ? (
              <>
                <NavLink to="/" end onClick={kapat}>Müşteri menüsü</NavLink>
                {!personelPaneli && <NavLink to="/mutfak" onClick={kapat}>Personel paneli</NavLink>}
              </>
            ) : (
              <>
                <NavLink to="/" end onClick={kapat}>Menü</NavLink>
                <NavLink to="/rezervasyon" onClick={kapat}>Masa ayırt</NavLink>
                {kullanici?.rol === 'musteri' && (
                  <>
                    <NavLink to="/siparislerim" onClick={kapat}>Siparişlerim</NavLink>
                    <NavLink to="/rezervasyonlarim" onClick={kapat}>Rezervasyonlarım</NavLink>
                    <NavLink to="/hesabim" onClick={kapat}>Hesabım</NavLink>
                  </>
                )}
              </>
            )}
          </div>
          {kullanici
            ? <button type="button" className="site-cikis" onClick={() => { kapat(); cikis(); yonlendir('/'); }}>Çıkış yap</button>
            : !yukleniyor && <NavLink className="site-giris" to="/giris" onClick={kapat}>Giriş yap</NavLink>}
        </div>
        {!personel && (
          <NavLink className="sepet-baglantisi" aria-label={'Sepet (' + adet + ')'} to="/sepet" onClick={kapat}>
            <span className="site-sepet-simge" aria-hidden="true" />
            <span className="site-sepet-yazi">Sepet</span>
            <span className="site-sepet-adet">{adet}</span>
          </NavLink>
        )}
      </nav>
    </header>
  );
}
