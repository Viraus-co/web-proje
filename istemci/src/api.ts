export type Rol = 'musteri' | 'personel';

export interface Kullanici {
  id: number;
  kullaniciAdi: string;
  rol: Rol;
}

export interface Urun {
  id: number;
  ad: string;
  aciklama: string;
  fiyatKurus: number;
  mevcut: boolean;
}

export interface Kategori {
  id: number;
  ad: string;
  urunler: Urun[];
}

export class ApiHatasi extends Error {
  constructor(readonly kod: number, mesaj: string) {
    super(mesaj);
  }
}

export async function istek<T>(yol: string, secenekler?: RequestInit): Promise<T> {
  const yanit = await fetch(`/api${yol}`, secenekler);
  if (!yanit.ok) {
    const govde: { detail?: unknown } = await yanit.json().catch(() => ({}));
    const mesaj = typeof govde.detail === 'string'
      ? govde.detail
      : yanit.status === 422
        ? 'Formdaki alanları kontrol edin.'
        : 'İstek tamamlanamadı. Lütfen tekrar deneyin.';
    throw new ApiHatasi(yanit.status, mesaj);
  }
  if (yanit.status === 204) return undefined as T;
  return yanit.json() as Promise<T>;
}

export function kimlikBasligi(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export function hataMesaji(hata: unknown, varsayilan: string): string {
  return hata instanceof ApiHatasi ? hata.message : varsayilan;
}

export function jsonIstek<T>(
  yol: string, token: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', veri?: object,
) {
  return istek<T>(yol, {
    method,
    headers: { ...kimlikBasligi(token), 'Content-Type': 'application/json' },
    body: veri === undefined ? undefined : JSON.stringify(veri),
  });
}
