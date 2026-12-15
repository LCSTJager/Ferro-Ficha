'use client';
import { useState } from 'react';
import Icon from '@/components/Icon';

// Caixa que abre e lista os exercícios com marcação; o que foi escolhido aparece em linhas iguais.
export default function FeaturedPicker({ names, value, onToggle, max = 3 }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const shown = names.filter((n) => n.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="fp">
      <button type="button" className="fp-box" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>{value.length ? `${value.length} de ${max} escolhidos` : 'Escolher exercícios'}</span>
        <Icon name="down" size={16} className={open ? 'fp-up' : ''} />
      </button>
      {value.length > 0 && (
        <div className="fp-picked">
          {value.map((n) => (
            <div key={n} className="fp-chosen"><Icon name="trophy" size={14} /><span>{n}</span>
              <button type="button" className="icon-btn" aria-label={'Tirar ' + n} onClick={() => onToggle(n)}><Icon name="x" size={14} /></button></div>
          ))}
        </div>
      )}
      {open && (
        <div className="fp-list">
          {names.length > 8 && <input className="fp-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" />}
          <div className="fp-scroll">
            {shown.map((n) => {
              const on = value.includes(n);
              return (
                <button type="button" key={n} className={'fp-opt' + (on ? ' on' : '')} onClick={() => onToggle(n)}>
                  <span className="fp-tick">{on ? <Icon name="check" size={13} /> : null}</span>{n}
                </button>
              );
            })}
            {!shown.length && <div className="faint" style={{ padding: 10, fontSize: 13 }}>Nada com esse nome.</div>}
          </div>
        </div>
      )}
    </div>
  );
}
