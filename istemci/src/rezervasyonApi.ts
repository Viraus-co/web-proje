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
  durum: 'aktif' | 'iptal';
}

export interface PersonelRezervasyonu extends Rezervasyon {
  kullaniciAdi: string;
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
