'use client';
import { useEffect, useRef, useState } from 'react';
import Modal from '@/components/Modal';

const BOX = 280;   // área de corte na tela (px)
const OUT = 256;   // lado da foto final (px)

// Corta a foto em círculo: arrastar para posicionar, controle para dar zoom.
export default function PhotoCropper({ file, onCancel, onDone }) {
  const [img, setImg] = useState(null);
  const [view, setView] = useState({ x: 0, y: 0, z: 1 }); // z = multiplicador sobre o zoom mínimo
  const drag = useRef(null);
  const pts = useRef(new Map());
  const pinch = useRef(null);

  useEffect(() => {
    let url = null; let dead = false;
    (async () => {
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
        if (!dead) setImg(bmp);
      } catch {
        url = URL.createObjectURL(file);
        const el = new Image();
        el.onload = () => { if (!dead) setImg(el); };
        el.onerror = () => onCancel('Não consegui abrir essa imagem.');
        el.src = url;
      }
    })();
    return () => { dead = true; if (url) URL.revokeObjectURL(url); };
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps

  const w = img?.width || 1, h = img?.height || 1;
  const base = BOX / Math.min(w, h);          // zoom mínimo: a foto cobre o quadrado
  const scale = base * view.z;

  function clamp(x, y, z) {
    const s = base * z;
    const maxX = Math.max(0, (w * s - BOX) / 2), maxY = Math.max(0, (h * s - BOX) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)), z };
  }
  const setZoom = (z) => setView((v) => clamp(v.x, v.y, Math.min(4, Math.max(1, z))));

  function down(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 1) drag.current = { sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y };
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z };
      drag.current = null;
    }
  }
  function move(e) {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2 && pinch.current) {
      const [a, b] = [...pts.current.values()];
      setZoom(pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d));
    } else if (drag.current) {
      const d = drag.current;
      setView((v) => clamp(d.ox + e.clientX - d.sx, d.oy + e.clientY - d.sy, v.z));
    }
  }
  function up(e) {
    pts.current.delete(e.pointerId);
    pinch.current = null;
    const rest = [...pts.current.values()][0];
    drag.current = rest ? { sx: rest.x, sy: rest.y, ox: view.x, oy: view.y } : null;
  }

  function confirm() {
    const c = document.createElement('canvas');
    c.width = c.height = OUT;
    const ctx = c.getContext('2d');
    // retângulo da foto original que está dentro do quadrado
    const sw = BOX / scale;
    const sx = w / 2 - sw / 2 - view.x / scale;
    const sy = h / 2 - sw / 2 - view.y / scale;
    ctx.drawImage(img, sx, sy, sw, sw, 0, 0, OUT, OUT);
    c.toBlob((blob) => (blob ? onDone(blob) : onCancel('Não consegui processar a imagem.')), 'image/jpeg', 0.85);
  }

  return (
    <Modal onClose={() => onCancel()}>
      <div className="modal-head"><h2>Cortar foto</h2></div>
      <div className="crop-stage" style={{ width: BOX, height: BOX }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={(e) => setZoom(view.z - e.deltaY / 400)}>
        {img && (
          <canvas className="crop-img" width={w} height={h} ref={(c) => { if (c && !c.dataset.d) { c.dataset.d = '1'; c.getContext('2d').drawImage(img, 0, 0); } }}
            style={{ width: w * scale, height: h * scale, transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px))` }} />
        )}
        <div className="crop-mask" />
      </div>
      <input className="crop-zoom" type="range" min="1" max="4" step="0.01" value={view.z} onChange={(e) => setZoom(parseFloat(e.target.value))} aria-label="Zoom" />
      <div className="faint" style={{ fontSize: 13, textAlign: 'center', marginTop: 4 }}>Arraste para posicionar. Use o controle ou os dois dedos para dar zoom.</div>
      <div className="crop-actions">
        <button className="btn" onClick={() => onCancel()}>Cancelar</button>
        <button className="btn btn-primary" disabled={!img} onClick={confirm}>Usar foto</button>
      </div>
    </Modal>
  );
}
