import { useEffect, useState } from 'react';

export function useCanliSiparis(token: string | null, yenile: () => void) {
  const [canli, setCanli] = useState(false);

  useEffect(() => {
    setCanli(false);
    if (!token) return;
    const oturumTokeni = token;
    const adres = new URL('/api/siparisler/canli', window.location.href);
    adres.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let kapatildi = false;
    let baglanti: WebSocket | undefined;
    let tekrar: number | undefined;
    let bekleme = 1000;

    function baglan() {
      const soket = new WebSocket(adres);
      baglanti = soket;
      soket.onopen = () => {
        if (!kapatildi) soket.send(oturumTokeni);
      };
      soket.onmessage = ({ data }) => {
        if (kapatildi) return;
        if (data === 'baglandi') {
          setCanli(true);
          bekleme = 1000;
          // Bağlantı kurulana kadar kaçırılan değişiklikleri de getir.
          yenile();
        } else if (data === 'yenile') {
          yenile();
        }
      };
      soket.onclose = ({ code }) => {
        if (kapatildi) return;
        setCanli(false);
        if (code === 4401) return;
        tekrar = window.setTimeout(baglan, bekleme);
        bekleme = Math.min(bekleme * 2, 15_000);
      };
    }

    baglan();
    return () => {
      kapatildi = true;
      window.clearTimeout(tekrar);
      baglanti?.close();
    };
  }, [token, yenile]);

  return canli;
}
