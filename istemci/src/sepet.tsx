import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Urun } from './api';

export interface SepetKalemi {
  urun: Urun;
  adet: number;
}

interface Sepet {
  kalemler: SepetKalemi[];
  adet: number;
  toplamKurus: number;
  ekle: (urun: Urun) => void;
  adetDegistir: (id: number, adet: number) => void;
  temizle: () => void;
}

const ANAHTAR = 'firin-sofra-sepet';
export const EN_COK_ADET = 99;
const SepetContext = createContext<Sepet | null>(null);

function kayitliSepetiOku(): SepetKalemi[] {
  try {
    const kayit: unknown = JSON.parse(localStorage.getItem(ANAHTAR) ?? '[]');
    if (!Array.isArray(kayit)) return [];
    return kayit.filter((kalem: SepetKalemi | null) =>
      kalem?.urun
      && Number.isInteger(kalem.urun.id)
      && typeof kalem.urun.ad === 'string'
      && Number.isInteger(kalem.urun.fiyatKurus)
      && Number.isInteger(kalem.adet)
      && kalem.adet >= 1
      && kalem.adet <= EN_COK_ADET);
  } catch {
    return [];
  }
}

export function SepetSaglayici({ children }: { children: ReactNode }) {
  const [kalemler, setKalemler] = useState(kayitliSepetiOku);

  useEffect(() => {
    localStorage.setItem(ANAHTAR, JSON.stringify(kalemler));
  }, [kalemler]);

  function ekle(urun: Urun) {
    if (!urun.mevcut) return;
    setKalemler((onceki) => {
      const kalem = onceki.find((aday) => aday.urun.id === urun.id);
      if (!kalem) return [...onceki, { urun, adet: 1 }];
      return onceki.map((aday) => aday === kalem
        ? { urun, adet: Math.min(kalem.adet + 1, EN_COK_ADET) }
        : aday);
    });
  }

  function adetDegistir(id: number, adet: number) {
    if (!Number.isInteger(adet) || adet < 0 || adet > EN_COK_ADET) return;
    setKalemler((onceki) => adet === 0
      ? onceki.filter((kalem) => kalem.urun.id !== id)
      : onceki.map((kalem) => kalem.urun.id === id ? { ...kalem, adet } : kalem));
  }

  const sepet = {
    kalemler,
    adet: kalemler.reduce((toplam, kalem) => toplam + kalem.adet, 0),
    toplamKurus: kalemler.reduce((toplam, kalem) => toplam + kalem.adet * kalem.urun.fiyatKurus, 0),
    ekle,
    adetDegistir,
    temizle: () => setKalemler([]),
  };
  return <SepetContext.Provider value={sepet}>{children}</SepetContext.Provider>;
}

export function useSepet() {
  const sepet = useContext(SepetContext);
  if (!sepet) throw new Error('Sepet sağlayıcısı bulunamadı.');
  return sepet;
}
