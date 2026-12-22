import { useId, useRef, type ReactNode, type RefObject } from 'react';

export type RozetTonu = 'sade' | 'onay' | 'bilgi' | 'uyari' | 'iptal';

export function DurumRozeti({ children, ton = 'sade' }: { children: ReactNode; ton?: RozetTonu }) {
  return <span className={'durum-rozeti rozet-' + ton}>{children}</span>;
}

export function SayfaBasligi({ baslik, aciklama, eylem, personel = false }: {
  baslik: string;
  aciklama?: string;
  eylem?: ReactNode;
  personel?: boolean;
}) {
  return (
    <div className={personel ? 'sayfa-basligi personel-basligi' : 'sayfa-basligi'}>
      <div>
        <h1>{baslik}</h1>
        {aciklama && <p>{aciklama}</p>}
      </div>
      {eylem && <div className="sayfa-baslik-eylem">{eylem}</div>}
    </div>
  );
}

export function BosDurum({ baslik, aciklama, children }: {
  baslik: string;
  aciklama?: string;
  children?: ReactNode;
}) {
  return (
    <div className="bos-durum">
      <h2>{baslik}</h2>
      {aciklama && <p>{aciklama}</p>}
      {children && <div className="bos-durum-eylem">{children}</div>}
    </div>
  );
}

export function PersonelFormPenceresi({ pencere, baslik, bekliyor, children }: {
  pencere: RefObject<HTMLDialogElement | null>;
  baslik: string;
  bekliyor: boolean;
  children: ReactNode;
}) {
  const baslikId = useId();
  return (
    <dialog
      className="personel-form-penceresi"
      ref={pencere}
      aria-labelledby={baslikId}
      onCancel={(olay) => { if (bekliyor) olay.preventDefault(); }}
    >
      <h2 id={baslikId}>{baslik}</h2>
      {children}
    </dialog>
  );
}

export function IptalOnayi({ etiket, baslik, aciklama, engelli, isleniyor, onayla }: {
  etiket: string;
  baslik: string;
  aciklama: string;
  engelli: boolean;
  isleniyor: boolean;
  onayla: () => void;
}) {
  const pencere = useRef<HTMLDialogElement>(null);
  const baslikId = useId();
  const aciklamaId = useId();
  return (
    <>
      <button type="button" className="iptal-dugmesi" disabled={engelli} onClick={() => pencere.current?.showModal()}>
        {isleniyor ? 'İptal ediliyor…' : etiket}
      </button>
      <dialog ref={pencere} className="iptal-onay-penceresi" aria-labelledby={baslikId} aria-describedby={aciklamaId}>
        <h2 id={baslikId}>{baslik}</h2>
        <p id={aciklamaId}>{aciklama}</p>
        <div className="form-islemleri">
          <button type="button" className="kenarli" autoFocus onClick={() => pencere.current?.close()}>Vazgeç</button>
          <button type="button" className="iptal-dugmesi" disabled={engelli} onClick={() => {
            pencere.current?.close();
            onayla();
          }}>İptali onayla</button>
        </div>
      </dialog>
    </>
  );
}
