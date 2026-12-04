'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { subscribeConfirm } from '@/lib/confirm';

export default function ConfirmHost() {
  const [queue, setQueue] = useState([]);
  const [typed, setTyped] = useState('');
  const cancelRef = useRef(null);
  const current = queue[0];

  useEffect(() => subscribeConfirm((req) => setQueue((q) => [...q, req])), []);

  function answer(value) {
    current.resolve(value);
    setTyped('');
    setQueue((q) => q.slice(1));
  }

  // foco em "Cancelar" (o lado seguro) e Esc cancela
  useEffect(() => {
    if (!current) return;
    cancelRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') answer(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current]);

  if (!current) return null;
  const tone = current.tone || (current.danger !== false ? 'danger' : 'accent');
  const danger = tone === 'danger';
  const armed = !current.typeToConfirm || typed.trim().toUpperCase() === current.typeToConfirm.toUpperCase();

  return (
    <div className="modal-backdrop confirm-backdrop" onClick={(e) => { if (e.target === e.currentTarget) answer(false); }}>
      <div className={'modal confirm-box' + (tone === 'success' ? ' success' : '')} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-msg">
        <div className={'confirm-icon' + (tone === 'danger' ? ' danger' : tone === 'success' ? ' success' : '')}><Icon name={current.icon || (tone === 'success' ? 'check' : 'alert')} size={22} /></div>
        <h2 id="confirm-title">{current.title || 'Confirmar'}</h2>
        {current.message ? <p id="confirm-msg">{current.message}</p> : null}
        {current.items?.length ? (
          <div className="confirm-items">
            {current.items.map((it, i) => <span className="confirm-item" key={i}>{it}</span>)}
          </div>
        ) : null}
        {current.typeToConfirm && (
          <div className="field" style={{ textAlign: 'left' }}>
            <label>Digite {current.typeToConfirm} para confirmar</label>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
        )}
        <div className="confirm-actions">
          <button ref={cancelRef} className="btn" onClick={() => answer(false)}>{current.cancelLabel || 'Cancelar'}</button>
          <button className={'btn ' + (tone === 'danger' ? 'btn-danger-solid' : tone === 'success' ? 'btn-success' : 'btn-primary')} disabled={!armed} onClick={() => answer(true)}>
            {current.confirmLabel || 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
}
