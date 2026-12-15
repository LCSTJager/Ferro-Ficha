'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import InstallGuide from '@/components/InstallGuide';
import { isMobile, isStandalone } from '@/lib/push';

const KEY = 'ferroficha_install_dismissed';
const DAYS = 14;

// Aparece só no celular, fora do app instalado. Dispensar esconde por 14 dias.
export default function InstallBanner() {
  const [show, setShow] = useState(false);
  const [guide, setGuide] = useState(false);

  useEffect(() => {
    if (!isMobile() || isStandalone()) return;
    let at = 0;
    try { at = Number(localStorage.getItem(KEY)) || 0; } catch { /* sem storage */ }
    if (Date.now() - at > DAYS * 86400000) setShow(true);
  }, []);

  function dismiss() {
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ok */ }
    setShow(false);
  }

  if (!show) return null;
  return (
    <>
      <div className="install-banner">
        <span className="ib-ic"><Icon name="download" size={18} /></span>
        <div className="ib-text"><b>Instale o app</b><span>Mais rápido e com avisos.</span></div>
        <button className="btn btn-sm btn-primary" onClick={() => setGuide(true)}>Ver como</button>
        <button className="icon-btn" onClick={dismiss} aria-label="Dispensar"><Icon name="x" size={16} /></button>
      </div>
      {guide && <InstallGuide onClose={() => setGuide(false)} />}
    </>
  );
}
