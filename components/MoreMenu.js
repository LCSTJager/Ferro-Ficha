'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '@/components/Icon';

// Botão "⋯" com um menu de ações secundárias. `items`: [{ label, icon, onClick, danger, disabled }]
export default function MoreMenu({ items, label = 'Mais ações' }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const btn = useRef(null);
  const menu = useRef(null);

  useEffect(() => {
    if (!open) return;
    const away = (e) => {
      if (menu.current?.contains(e.target) || btn.current?.contains(e.target)) return;
      setOpen(false);
    };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    const close = () => setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  function toggle(e) {
    e.stopPropagation();
    if (!open) {
      const r = btn.current.getBoundingClientRect();
      const w = 200;
      const h = items.length * 46 + 12;
      const left = Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8);
      const top = r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
      setPos({ left, top });
    }
    setOpen((o) => !o);
  }

  return (
    <>
      <button ref={btn} className="more-btn" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
        <Icon name="more" size={18} />
      </button>
      {open && createPortal(
        <div ref={menu} className="more-menu" role="menu" style={{ left: pos.left, top: pos.top }} onClick={(e) => e.stopPropagation()}>
          {items.map((it) => (
            <button key={it.label} role="menuitem" className={it.danger ? 'danger' : ''} disabled={it.disabled}
              onClick={() => { setOpen(false); it.onClick(); }}>
              {it.icon && <Icon name={it.icon} size={16} />}{it.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
