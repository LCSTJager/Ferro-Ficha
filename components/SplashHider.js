'use client';
import { useEffect } from 'react';

// Tira a tela de abertura assim que o app está pronto (sem tempo fixo): se a abertura
// já demorou, some na hora; se foi instantânea, fica o mínimo para a animação não piscar.
export default function SplashHider() {
  useEffect(() => {
    const el = document.getElementById('splash');
    if (!el) return undefined;
    let t2;
    const t1 = setTimeout(() => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        el.classList.add('out');
        t2 = setTimeout(() => el.remove(), 400);
      }));
    }, Math.max(120, 450 - performance.now()));
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  return null;
}
