import { istek, kimlikBasligi } from './api';
import type { SepetKalemi } from './sepet';

export type SiparisDurumu = 'taslak' | 'alindi' | 'hazirlaniyor' | 'hazir' | 'teslim' | 'iptal';

export interface SiparisKalemi {
  id: number;
  urunId: number;
  urunAdi: string;
  adet: number;
  birimFiyatKurus: number | null;
}

export interface Siparis {
  id: number;
  durum: SiparisDurumu;
  olusturmaZamani: string;
  toplamKurus: number | null;
  kalemler: SiparisKalemi[];
}

export const DURUM_ETIKETI: Record<SiparisDurumu, string> = {
  taslak: 'Taslak',
  alindi: 'Alındı',
  hazirlaniyor: 'Hazırlanıyor',
  hazir: 'Hazır',
  teslim: 'Teslim edildi',
  iptal: 'İptal edildi',
};

const para = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });

export function tutariBicimle(kurus: number): string {
  return para.format(kurus / 100);
}

export async function siparisVer(
  kullaniciId: number, token: string, kalemler: SepetKalemi[],
): Promise<Siparis> {
  const icerik = kalemler
    .map(({ urun, adet }) => ({ urunId: urun.id, adet }))
    .sort((a, b) => a.urunId - b.urunId);
  const imza = JSON.stringify(icerik);
  const kayitAnahtari = 'firin-sofra-siparis-' + kullaniciId;
  const eskiKayit = localStorage.getItem(kayitAnahtari);
  const kayit = eskiKayit?.split('|', 2);
  const anahtar = kayit?.[1] === imza ? kayit[0] : crypto.randomUUID();
  localStorage.setItem(kayitAnahtari, anahtar + '|' + imza);

  const headers = { ...kimlikBasligi(token), 'Content-Type': 'application/json' };
  const taslak = await istek<Siparis>('/siparisler?islemAnahtari=' + anahtar, {
    method: 'POST', headers,
  });
  if (taslak.durum !== 'taslak') {
    localStorage.removeItem(kayitAnahtari);
    return taslak;
  }
  const yol = '/siparisler/' + taslak.id;
  for (const kalem of icerik) {
    await istek<SiparisKalemi>(yol + '/kalemler', {
      method: 'POST', headers, body: JSON.stringify(kalem),
    });
  }
  const siparis = await istek<Siparis>(yol + '/onayla', { method: 'POST', headers });
  localStorage.removeItem(kayitAnahtari);
  return siparis;
}

export function siparisDurumunuGuncelle(token: string, id: number, durum: SiparisDurumu) {
  return istek<Siparis>('/siparisler/' + id + '/durum', {
    method: 'PATCH',
    headers: { ...kimlikBasligi(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ durum }),
  });
}
