const KLASOR = '/gorseller/menu/';

export const SOFRA_FOTOGRAFI = KLASOR + 'sofra.webp';

const YEMEKLER = new Map([
  ['fırınlanmış pancar', 'firinlanmis-pancar'],
  ['günün çorbası', 'gunun-corbasi'],
  ['taş fırın tavuk', 'tas-firin-tavuk'],
  ['mantarlı erişte', 'mantarli-eriste'],
  ['kuzu tandır', 'kuzu-tandir'],
  ['fırın sütlaç', 'firin-sutlac'],
]);

export function yemekFotografi(ad: string): string | undefined {
  const dosya = YEMEKLER.get(ad.normalize('NFC').trim().toLocaleLowerCase('tr-TR'));
  return dosya ? KLASOR + dosya + '.webp' : undefined;
}
