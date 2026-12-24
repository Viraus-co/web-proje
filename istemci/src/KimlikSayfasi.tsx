import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { hataMesaji, istek, type Rol } from './api';
import { useOturum } from './oturum';
import { KIMLIK_FOTOGRAFI } from './sayfaGorselleri';

const DONUS_ROLLERI = new Map<string, Rol | 'giris'>([
  ['/hesabim', 'giris'],
  ['/siparislerim', 'musteri'],
  ['/rezervasyonlarim', 'musteri'],
  ['/personel', 'personel'],
  ['/mutfak', 'personel'],
  ['/yonetim/menu', 'personel'],
  ['/personel/rezervasyonlar', 'personel'],
]);

export function KimlikSayfasi({ kayit = false }: { kayit?: boolean }) {
  const { giris } = useOturum();
  const yonlendir = useNavigate();
  const [parametreler] = useSearchParams();
  const donus = parametreler.get('donus');
  const arama = new URLSearchParams(parametreler);
  arama.delete('donus');
  const musteriHedefi = donus === 'sepet' ? '/sepet'
    : donus === 'rezervasyon' ? '/rezervasyon?' + arama.toString() : '/hesabim';
  const hedefRol = donus ? DONUS_ROLLERI.get(donus) : undefined;
  const kimlikSorgusu = donus === 'sepet' || donus === 'rezervasyon' || hedefRol
    ? '?' + parametreler.toString() : '';
  const [kullaniciAdi, setKullaniciAdi] = useState('');
  const [sifre, setSifre] = useState('');
  const [sifreGorunur, setSifreGorunur] = useState(false);
  const [hata, setHata] = useState('');
  const [bekliyor, setBekliyor] = useState(false);
  const baslik = kayit ? 'Hesap oluştur' : 'Giriş yap';

  async function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault();
    if (bekliyor) return;
    setBekliyor(true);
    setHata('');
    try {
      if (kayit) {
        await istek('/auth/kayit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kullaniciAdi, sifre }),
        });
      }
      const hesap = await giris(kullaniciAdi, sifre);
      const izinliDonus = donus && (hedefRol === 'giris' || hedefRol === hesap.rol);
      const varsayilan = hesap.rol === 'personel' ? '/personel' : musteriHedefi;
      const hedef = izinliDonus ? donus : varsayilan;
      yonlendir(hedef, { replace: true });
    } catch (sorun) {
      setHata(hataMesaji(sorun, 'Sunucuya ulaşılamadı. Tekrar deneyin.'));
    } finally {
      setBekliyor(false);
    }
  }

  return (
    <section className="icerik kimlik-sayfasi" aria-labelledby="kimlik-baslik">
      <div className="kimlik-paneli">
        <div className="kimlik-icerik">
          <Link className="kimlik-menu-baglantisi" to="/"><span aria-hidden="true">←</span> Menüye dön</Link>
          <h1 id="kimlik-baslik">{baslik}</h1>
          <p className="kimlik-aciklama">
            {kayit ? 'Sipariş vermek ve masa ayırtmak için müşteri hesabınızı oluşturun.' : 'Siparişlerinizi ve rezervasyonlarınızı hesabınızdan takip edin.'}
          </p>
          <form onSubmit={gonder} className="kimlik-formu">
            <div className="form-alani">
              <label htmlFor="kullanici-adi">Kullanıcı adı</label>
              <input
                id="kullanici-adi"
                autoComplete="username"
                aria-describedby={kayit ? 'ad-ipucu' : undefined}
                value={kullaniciAdi}
                onChange={(olay) => setKullaniciAdi(olay.target.value)}
                pattern={kayit ? '[A-Za-z0-9_]{3,32}' : undefined}
                maxLength={32}
                required
              />
              {kayit && <small id="ad-ipucu">3–32 karakter. İngilizce harf, rakam ve alt çizgi kullanın.</small>}
            </div>
            <div className="form-alani">
              <label htmlFor="sifre">Şifre</label>
              <div className="sifre-alani">
                <input
                  id="sifre"
                  type={sifreGorunur ? 'text' : 'password'}
                  autoComplete={kayit ? 'new-password' : 'current-password'}
                  aria-describedby={kayit ? 'sifre-ipucu' : undefined}
                  minLength={kayit ? 8 : undefined}
                  maxLength={72}
                  value={sifre}
                  onChange={(olay) => setSifre(olay.target.value)}
                  required
                />
                <button
                  type="button"
                  className="sifre-dugmesi"
                  aria-label={sifreGorunur ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  aria-controls="sifre"
                  onClick={() => setSifreGorunur((onceki) => !onceki)}
                >{sifreGorunur ? 'Gizle' : 'Göster'}</button>
              </div>
              {kayit && <small id="sifre-ipucu">En az 8 karakter.</small>}
            </div>
            {hata && <p className="hata" role="alert">{hata}</p>}
            <button className="birincil" type="submit" disabled={bekliyor}>
              {bekliyor ? 'İşleniyor…' : baslik}
            </button>
          </form>
          <p className="kimlik-diger">
            {kayit ? 'Zaten hesabınız var mı? ' : 'Hesabınız yok mu? '}
            <Link to={(kayit ? '/giris' : '/kayit') + kimlikSorgusu}>{kayit ? 'Giriş yap' : 'Hesap oluştur'}</Link>
          </p>
        </div>
      </div>
      <img className="kimlik-fotograf" src={KIMLIK_FOTOGRAFI} alt="" width={768} height={960} decoding="async" />
    </section>
  );
}
