import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiHatasi, istek, kimlikBasligi, type Kullanici } from './api';

const TOKEN_ANAHTARI = 'firin-sofra-token';

interface Oturum {
  token: string | null;
  kullanici: Kullanici | null;
  yukleniyor: boolean;
  hata: boolean;
  tekrarDene: () => void;
  giris: (kullaniciAdi: string, sifre: string) => Promise<Kullanici>;
  cikis: () => void;
}

const OturumContext = createContext<Oturum | null>(null);

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_ANAHTARI));
  const [kullanici, setKullanici] = useState<Kullanici | null>(null);
  const [yukleniyor, setYukleniyor] = useState(Boolean(token));
  const [hata, setHata] = useState(false);
  const [deneme, setDeneme] = useState(0);

  useEffect(() => {
    if (!token) return;
    const kontrol = new AbortController();
    istek<Kullanici>('/auth/ben', {
      headers: kimlikBasligi(token),
      signal: kontrol.signal,
    })
      .then(setKullanici)
      .catch((sorun: unknown) => {
        if (kontrol.signal.aborted) return;
        if (sorun instanceof ApiHatasi && sorun.kod === 401) {
          localStorage.removeItem(TOKEN_ANAHTARI);
          setToken(null);
          setKullanici(null);
        } else {
          setHata(true);
        }
      })
      .finally(() => {
        if (!kontrol.signal.aborted) setYukleniyor(false);
      });
    return () => kontrol.abort();
  }, [token, deneme]);

  function tekrarDene() {
    setHata(false);
    setYukleniyor(true);
    setDeneme((onceki) => onceki + 1);
  }

  async function giris(kullaniciAdi: string, sifre: string) {
    const { access_token } = await istek<{ access_token: string }>('/auth/token', {
      method: 'POST',
      body: new URLSearchParams({ username: kullaniciAdi, password: sifre }),
    });
    const hesap = await istek<Kullanici>('/auth/ben', { headers: kimlikBasligi(access_token) });
    localStorage.setItem(TOKEN_ANAHTARI, access_token);
    setKullanici(hesap);
    setHata(false);
    setYukleniyor(false);
    setToken(access_token);
    return hesap;
  }

  function cikis() {
    localStorage.removeItem(TOKEN_ANAHTARI);
    setToken(null);
    setKullanici(null);
    setYukleniyor(false);
    setHata(false);
  }

  return (
    <OturumContext.Provider value={{ token, kullanici, yukleniyor, hata, tekrarDene, giris, cikis }}>
      {children}
    </OturumContext.Provider>
  );
}

export function useOturum() {
  const oturum = useContext(OturumContext);
  if (!oturum) throw new Error('Oturum sağlayıcısı bulunamadı.');
  return oturum;
}
