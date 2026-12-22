import { useEffect, useState } from 'react';
import { hataMesaji, istek, kimlikBasligi } from './api';

interface Liste<T> {
  yol: string;
  token?: string;
  veri: T[];
  hata: string;
}

export function useApiListesi<T>(yol: string | null, token?: string) {
  const [sonuc, setSonuc] = useState<Liste<T> | null>(null);
  const [deneme, setDeneme] = useState(0);
  const [bitirilenDeneme, setBitirilenDeneme] = useState(-1);

  useEffect(() => {
    if (!yol) return;
    const kontrol = new AbortController();
    istek<T[]>(yol, { signal: kontrol.signal, headers: token ? kimlikBasligi(token) : undefined })
      .then((veri) => {
        if (!kontrol.signal.aborted) setSonuc({ yol, token, veri, hata: '' });
      })
      .catch((sorun) => {
        if (kontrol.signal.aborted) return;
        const hata = hataMesaji(sorun, 'Liste yüklenemedi. Lütfen tekrar deneyin.');
        setSonuc((onceki) => ({
          yol, token, hata, veri: onceki && onceki.yol === yol && onceki.token === token ? onceki.veri : [],
        }));
      })
      .finally(() => {
        if (!kontrol.signal.aborted) setBitirilenDeneme(deneme);
      });
    return () => kontrol.abort();
  }, [yol, token, deneme]);

  const gecerli = sonuc && sonuc.yol === yol && sonuc.token === token ? sonuc : null;
  return {
    veri: gecerli?.veri ?? null,
    hata: gecerli?.hata ?? '',
    yukleniyor: yol !== null && (!gecerli || bitirilenDeneme !== deneme),
    yenile: () => setDeneme((onceki) => onceki + 1),
  };
}
