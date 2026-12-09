'use client';
import { useEffect, useRef } from 'react';

export default function Modal({ onClose, children }) {
  const ref = useRef(null);

  // iPhone: o teclado cobre a parte de baixo da tela sem mudar a altura do layout, então
  // a folha presa embaixo ficava escondida atrás dele. Acompanhamos a área realmente
  // visível (visualViewport) para a folha ficar logo acima do teclado.
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return undefined;
    const fit = () => {
      el.style.top = vv.offsetTop + 'px';
      el.style.bottom = 'auto';
      el.style.height = vv.height + 'px';
    };
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    fit();
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, []);

  return (
    <div
      ref={ref}
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">{children}</div>
    </div>
  );
}
