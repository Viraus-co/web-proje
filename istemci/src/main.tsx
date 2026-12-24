import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router';
import type { Rol } from './api';
import { DurumRozeti, SayfaBasligi } from './sayfaBilesenleri';
import { KimlikSayfasi } from './KimlikSayfasi';
import { MenuSayfasi } from './MenuSayfasi';
import { MusteriHesapOzeti } from './MusteriHesapOzeti';
import { MenuYonetimiSayfasi } from './MenuYonetimiSayfasi';
import { OturumSaglayici, useOturum } from './oturum';
import { SepetSayfasi } from './SepetSayfasi';
import { SiparisSayfasi } from './SiparisSayfasi';
import { RezervasyonSayfasi } from './RezervasyonSayfasi';
import { RezervasyonlarimSayfasi } from './RezervasyonlarimSayfasi';
import { PersonelRezervasyonSayfasi } from './PersonelRezervasyonSayfasi';
import { SepetSaglayici } from './sepet';
import { SiteGezinme } from './SiteGezinme';
import './stil.css';

function SayfaMesaji({ baslik, children }: { baslik: string; children?: ReactNode }) {
  return <section className="icerik durum-sayfasi"><SayfaBasligi baslik={baslik} />{children}</section>;
}

function KorunanSayfa({ children, rol }: { children: ReactNode; rol?: Rol }) {
  const { kullanici, yukleniyor, hata, tekrarDene } = useOturum();
  const { pathname } = useLocation();
  if (yukleniyor) {
    return <SayfaMesaji baslik="Hesap"><p className="bildirim" role="status">Oturum kontrol ediliyor…</p></SayfaMesaji>;
  }
  if (hata) {
    return (
      <SayfaMesaji baslik="Oturum açılamadı">
        <p className="hata" role="alert">Oturum kontrolü için sunucuya ulaşılamadı.</p>
        <button className="birincil" onClick={tekrarDene}>Tekrar dene</button>
      </SayfaMesaji>
    );
  }
  if (!kullanici) {
    const sorgu = new URLSearchParams({ donus: pathname });
    return <Navigate to={'/giris?' + sorgu.toString()} replace />;
  }
  if (rol && kullanici.rol !== rol) {
    return (
      <SayfaMesaji baslik="Erişim kısıtlı">
        <p className="hata" role="alert">Bu sayfaya erişim yetkiniz yok.</p>
        <Link className="dugme birincil" to="/">Menüye dön</Link>
      </SayfaMesaji>
    );
  }
  return children;
}

const PERSONEL_BAGLANTILARI = [
  { yol: '/mutfak', ad: 'Mutfak', simge: 'mutfak', aciklama: 'Aktif siparişleri gör ve hazırlık durumlarını güncelle.' },
  { yol: '/yonetim/menu', ad: 'Menü yönetimi', simge: 'menu', aciklama: 'Ürün ekle, fiyatı ve satış durumunu değiştir.' },
  { yol: '/personel/rezervasyonlar', ad: 'Masa yönetimi', simge: 'masa', aciklama: 'Günlük rezervasyonları ve masaları yönet.' },
];

function HesapSayfasi({ personel = false }: { personel?: boolean }) {
  const { kullanici } = useOturum();
  if (!kullanici) return null;
  const personelHesabi = kullanici.rol === 'personel';
  return (
    <section className="icerik siparis-sayfasi">
      <SayfaBasligi baslik={personel ? 'Personel hesabı' : 'Hesabım'} personel={personelHesabi} />
      <div className={personelHesabi ? 'hesap-ozeti' : 'hesap-ozeti musteri-hesap-profili'}>
        <span className="hesap-bas-harf" aria-hidden="true">{kullanici.kullaniciAdi.slice(0, 1).toLocaleUpperCase('tr-TR')}</span>
        <div>
          <p>Kullanıcı adı</p>
          <h2>{kullanici.kullaniciAdi}</h2>
        </div>
        <DurumRozeti ton={personelHesabi ? 'bilgi' : 'onay'}>{personelHesabi ? 'Personel' : 'Müşteri'}</DurumRozeti>
      </div>
      {personelHesabi ? (
        <nav className="hesap-baglantilari" aria-label="Hesap işlemleri">
          {PERSONEL_BAGLANTILARI.map(({ yol, ad, aciklama }) => (
            <Link className="hesap-islem" to={yol} key={yol}>
              <strong>{ad}<span aria-hidden="true">↗</span></strong>
              <span>{aciklama}</span>
            </Link>
          ))}
        </nav>
      ) : <MusteriHesapOzeti />}
    </section>
  );
}

function Uygulama() {
  const { kullanici } = useOturum();
  const { pathname } = useLocation();
  const personel = kullanici?.rol === 'personel';
  const sayfaYolu = pathname.replace(/\/+$/, '').toLowerCase();
  const personelPaneli = personel && (sayfaYolu === '/personel'
    || PERSONEL_BAGLANTILARI.some(({ yol }) => sayfaYolu === yol));
  return (
    <>
      <a className="icerige-atla" href="#ana-icerik">Ana içeriğe geç</a>
      <SiteGezinme personelPaneli={personelPaneli} />
      <div className={personelPaneli ? 'icerik personel-paneli' : undefined}>
        {personelPaneli && (
          <aside className="personel-kenar">
            <nav aria-label="Personel paneli">
              {PERSONEL_BAGLANTILARI.map(({ yol, ad, simge }) => (
                <NavLink key={yol} to={yol} end>
                  <span aria-hidden="true" className={'personel-simge simge-' + simge} />
                  {ad}
                </NavLink>
              ))}
              <NavLink to="/personel" end>
                <span aria-hidden="true" className="personel-simge simge-hesap" />
                Personel hesabı
              </NavLink>
            </nav>
          </aside>
        )}
        <main id="ana-icerik" tabIndex={-1}>
          <Routes>
            <Route path="/" element={<MenuSayfasi />} />
            <Route path="/sepet" element={<SepetSayfasi />} />
            <Route path="/rezervasyon" element={<RezervasyonSayfasi />} />
            <Route path="/rezervasyonlarim" element={<KorunanSayfa rol="musteri"><RezervasyonlarimSayfasi /></KorunanSayfa>} />
            <Route path="/yonetim/menu" element={<KorunanSayfa rol="personel"><MenuYonetimiSayfasi /></KorunanSayfa>} />
            <Route path="/personel/rezervasyonlar" element={<KorunanSayfa rol="personel"><PersonelRezervasyonSayfasi /></KorunanSayfa>} />
            <Route path="/siparislerim" element={<KorunanSayfa rol="musteri"><SiparisSayfasi key="musteri" /></KorunanSayfa>} />
            <Route path="/mutfak" element={<KorunanSayfa rol="personel"><SiparisSayfasi key="mutfak" mutfak /></KorunanSayfa>} />
            <Route path="/giris" element={<KimlikSayfasi key="giris" />} />
            <Route path="/kayit" element={<KimlikSayfasi key="kayit" kayit />} />
            <Route path="/hesabim" element={<KorunanSayfa><HesapSayfasi /></KorunanSayfa>} />
            <Route path="/personel" element={
              <KorunanSayfa rol="personel"><HesapSayfasi personel /></KorunanSayfa>
            } />
            <Route path="*" element={<SayfaMesaji baslik="Sayfa bulunamadı"><Link className="dugme birincil" to="/">Menüye dön</Link></SayfaMesaji>} />
          </Routes>
        </main>
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <OturumSaglayici><SepetSaglayici><Uygulama /></SepetSaglayici></OturumSaglayici>
    </BrowserRouter>
  </StrictMode>,
);
