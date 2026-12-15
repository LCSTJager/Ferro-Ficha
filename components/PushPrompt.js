'use client';
import { useEffect, useState } from 'react';
import PushModal from '@/components/PushModal';
import { pushState } from '@/lib/push';

const OPENS = 'ferroficha_opens';
const OFF_FLAG = 'ferroficha_push_off';
const EVERY = 5; // convida na 1ª abertura e depois a cada 5 aberturas

// Ao abrir o app: se os avisos não estão ligados, pergunta (sem poluir o Perfil).
export default function PushPrompt() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let timer;
    (async () => {
      let n = 0;
      try {
        n = (Number(localStorage.getItem(OPENS)) || 0) + 1;
        localStorage.setItem(OPENS, String(n));
        if (localStorage.getItem(OFF_FLAG)) return; // desligou de propósito
      } catch { return; }
      if (!(n === 1 || n % EVERY === 0)) return;
      if ((await pushState()) !== 'off') return; // já ligado, bloqueado, sem suporte ou falta instalar
      if (typeof Notification !== 'undefined' && Notification.permission !== 'default') return;
      timer = setTimeout(() => setShow(true), 2500); // deixa o app abrir primeiro
    })();
    return () => clearTimeout(timer);
  }, []);

  return show ? <PushModal auto onClose={() => setShow(false)} /> : null;
}
