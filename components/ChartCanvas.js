'use client';
import { useEffect, useRef } from 'react';

// `draw(ctx, w, h, hi)` desenha o gráfico e devolve o x de cada ponto. Tocar ou arrastar
// o dedo (ou passar o mouse) destaca o ponto mais próximo e o desenho mostra o detalhe.
export default function ChartCanvas({ draw, height = 160, deps = [] }) {
  const ref = useRef(null);
  const hiRef = useRef(null);
  const xsRef = useRef([]);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  function render() {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 300;
    canvas.width = w * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, height);
    const xs = drawRef.current(ctx, w, height, hiRef.current);
    xsRef.current = Array.isArray(xs) ? xs : [];
  }

  useEffect(() => {
    hiRef.current = null;
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  // tocar fora do gráfico limpa o destaque
  useEffect(() => {
    const away = (e) => {
      if (hiRef.current != null && e.target !== ref.current) { hiRef.current = null; render(); }
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pick(e) {
    const xs = xsRef.current;
    if (!xs.length) return;
    const x = e.clientX - ref.current.getBoundingClientRect().left;
    let best = 0;
    xs.forEach((px, i) => { if (Math.abs(px - x) < Math.abs(xs[best] - x)) best = i; });
    if (best !== hiRef.current) { hiRef.current = best; render(); }
  }

  return (
    <canvas
      ref={ref}
      style={{ width: '100%', display: 'block', touchAction: 'pan-y' }}
      height={height}
      onPointerDown={pick}
      onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pick(e); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse' && hiRef.current != null) { hiRef.current = null; render(); } }}
    />
  );
}
