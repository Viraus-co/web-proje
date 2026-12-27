import { useEffect, useState } from 'react';

export const SAAT_DILIMLERI = ['12:00', '13:30', '19:00', '20:30'] as const;
export type SaatDilimi = typeof SAAT_DILIMLERI[number];
export const EN_COK_KISI = 100;

export interface Masa {
  id: number;
  no: number;
  kapasite: number;
  bolum: string;
}

export interface Rezervasyon {
  id: number;
  masa: Masa;
  tarih: string;
  saatDilimi: SaatDilimi;
  kisiSayisi: number;
  durum: 'aktif' | 'iptal' | 'gecmis';
}

export interface PersonelRezervasyonu extends Rezervasyon {
  kullaniciAdi: string;
}

export const DURUM_ETIKETI = {
  aktif: 'Aktif', gecmis: 'Saati geçti', iptal: 'İptal edildi',
} as const;

export const DURUM_TONU = {
  aktif: 'onay', gecmis: 'sade', iptal: 'iptal',
} as const;

export function rezervasyonZamani({ tarih, saatDilimi }: Pick<Rezervasyon, 'tarih' | 'saatDilimi'>) {
  return tarih + 'T' + saatDilimi + ':00+03:00';
}

export function rezervasyonDurumu(kayit: Rezervasyon, simdi: number): Rezervasyon['durum'] {
  if (kayit.durum !== 'aktif') return kayit.durum;
  return Date.parse(rezervasyonZamani(kayit)) <= simdi ? 'gecmis' : 'aktif';
}

// Saat dilimleri tam dakikada başlar. Açık sayfayı yeni istek göndermeden güncelle.
export function useRezervasyonSaati() {
  const [simdi, setSimdi] = useState(Date.now);
  useEffect(() => {
    let zamanlayici: number;
    function guncelle() {
      window.clearTimeout(zamanlayici);
      const an = Date.now();
      setSimdi(an);
      zamanlayici = window.setTimeout(guncelle, 60_000 - an % 60_000);
    }
    guncelle();
    document.addEventListener('visibilitychange', guncelle);
    return () => {
      window.clearTimeout(zamanlayici);
      document.removeEventListener('visibilitychange', guncelle);
    };
  }, []);
  return simdi;
}

const tarihParcalari = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
});
const tarihEtiketi = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul', dateStyle: 'long',
});

export function bugununTarihi(): string {
  const parcalar = Object.fromEntries(tarihParcalari.formatToParts().map(({ type, value }) => [type, value]));
  return [parcalar.year, parcalar.month, parcalar.day].join('-');
}

export function tarihiBicimle(tarih: string): string {
  return tarihEtiketi.format(new Date(tarih + 'T00:00:00+03:00'));
}

export function saatDilimiMi(deger: string | null): deger is SaatDilimi {
  return SAAT_DILIMLERI.some((dilim) => dilim === deger);
}
