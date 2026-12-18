'use client';
import { useEffect } from 'react';

// Refração real do Liquid Glass: filtro SVG no backdrop. Só Chromium renderiza isso;
// Safari/Firefox ignoram (e o @supports mente no Safari), então detectamos o motor.
function dispMap(w, h, r, bezel) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  const img = x.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      // distância à borda do retângulo arredondado
      const cx = Math.min(Math.max(i, r), w - r), cy = Math.min(Math.max(j, r), h - r);
      const d = r - Math.hypot(i - cx, j - cy); // >0 dentro
      const k = (j * w + i) * 4;
      let dx = 128, dy = 128;
      if (d >= 0 && d < bezel) {
        const t = 1 - d / bezel; // 1 na borda → 0 no interior
        const m = Math.pow(t, 2.2) * 127;
        const L = Math.hypot(i - cx, j - cy) || 1;
        dx = 128 + (-(i - cx) / L) * m; dy = 128 + (-(j - cy) / L) * m;
      }
      img.data[k] = dx; img.data[k + 1] = dy; img.data[k + 2] = 128; img.data[k + 3] = d >= 0 ? 255 : 0;
    }
  }
  x.putImageData(img, 0, 0);
  return c.toDataURL();
}

export default function GlassRefract() {
  useEffect(() => {
    const isChromium = !!navigator.userAgentData?.brands?.some((b) => /Chromium/.test(b.brand));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isChromium || reduce) return;
    const root = document.documentElement;
    let svg;
    function build() {
      remove();
      const nav = document.querySelector('.bottom-nav');
      const mk = (id, w, h, r, bezel, scale) => {
        const w2 = Math.round(w), h2 = Math.round(h);
        return `<filter id="${id}" x="0" y="0" width="${w2}" height="${h2}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="0.6" result="b"/>
          <feImage href="${dispMap(w2, h2, r, bezel)}" x="0" y="0" width="${w2}" height="${h2}" result="map"/>
          <feDisplacementMap in="b" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>
        </filter>`;
      };
      const nw = nav ? nav.getBoundingClientRect().width : 0;
      const nh = nav ? nav.getBoundingClientRect().height : 0;
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
      svg.style.cssText = 'position:absolute;pointer-events:none';
      svg.innerHTML = '<defs>' + (nw ? mk('ff-refract-nav', nw, nh, Math.min(32, nh / 2), 16, 18) : '') + mk('ff-refract-fab', 58, 58, 29, 14, 12) + '</defs>';
      document.body.appendChild(svg);
      root.setAttribute('data-glass-refract', '');
    }
    function remove() { svg?.remove(); svg = null; root.removeAttribute('data-glass-refract'); }
    function sync() { root.getAttribute('data-skin') === 'glass' ? build() : remove(); }
    sync();
    window.addEventListener('ff-skin', sync);
    let t; const onR = () => { clearTimeout(t); t = setTimeout(sync, 250); };
    window.addEventListener('resize', onR);
    return () => { window.removeEventListener('ff-skin', sync); window.removeEventListener('resize', onR); remove(); };
  }, []);
  return null;
}
