'use client';
import { useEffect } from 'react';

// Tira a tela de abertura assim que o app está pronto (sem tempo fixo): se a abertura
// já demorou, some na hora; se foi instantânea, fica o mínimo para a animação não piscar.
export default function SplashHider() {
  useEffect(() => {
    const el = document.getElementById('splash');
    if (!el) return undefined;
    // Só esconde (classe), nunca remove o nó: ele pertence ao React, e tirá-lo do DOM
    // quebrava a navegação ("removeChild/insertBefore") ao trocar de página.
    const t1 = setTimeout(() => {
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('out')));
    }, Math.max(120, 450 - performance.now()));
    return () => clearTimeout(t1);
  }, []);
  return null;
}
