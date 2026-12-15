'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import InstallGuide from '@/components/InstallGuide';
import PushPrefs from '@/components/PushPrefs';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';
import { pushState, enablePush, disablePush, sendTestPush } from '@/lib/push';

const OFF_FLAG = 'ferroficha_push_off'; // quem desligou de propósito não recebe mais o convite

// Pop-up dos avisos: convite automático (auto) ou painel aberto pelo menu do Perfil.
export default function PushModal({ onClose, auto = false }) {
  const [supabase] = useState(() => createClient());
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);

  useEffect(() => { pushState().then(setState).catch(() => setState('unsupported')); }, []);

  async function turnOn() {
    setBusy(true);
    try {
      const st = await enablePush(supabase);
      try { localStorage.removeItem(OFF_FLAG); } catch { /* ok */ }
      setState(st);
      if (st === 'on') { toast('Avisos ligados.'); if (auto) onClose(); }
    } catch { toast('Não deu pra ligar. Tente de novo.', 'error'); }
    setBusy(false);
  }
  async function turnOff() {
    setBusy(true);
    try {
      setState(await disablePush(supabase));
      try { localStorage.setItem(OFF_FLAG, '1'); } catch { /* ok */ }
    } catch { toast('Não deu pra desligar.', 'error'); }
    setBusy(false);
  }
  async function test() {
    setBusy(true);
    try { await sendTestPush(supabase); toast('Aviso a caminho...'); } catch { toast('Não deu pra testar.', 'error'); }
    setTimeout(() => setBusy(false), 1500);
  }

  if (guide) return <InstallGuide onClose={() => setGuide(false)} />;
  if (!state) return null;

  const copy = {
    off: ['Ligar os avisos?', 'Ficha, comentário, amigos e um empurrão quando você sumir.'],
    on: ['Avisos', 'Escolha o que chega.'],
    'needs-install': ['Avisos', 'Instale o app primeiro.'],
    denied: ['Avisos bloqueados', 'Libere nos ajustes do aparelho.'],
    unsupported: ['Avisos', 'Este navegador não liga avisos.'],
  }[state];

  return (
    <Modal onClose={onClose}>
      <div className="modal-head"><h2>{copy[0]}</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button></div>
      <div className="push-hero"><span className="ib-ic"><Icon name="bell" size={20} /></span><p className="faint">{copy[1]}</p></div>
      {state === 'off' && <>
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy} onClick={turnOn}>Ativar</button>
        <button className="btn" style={{ width: '100%', marginTop: 10 }} onClick={onClose}>Agora não</button>
      </>}
      {state === 'on' && <PushPrefs />}
      {state === 'on' && <div className="row" style={{ marginTop: 12 }}>
        <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={test}>Testar</button>
        <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={turnOff}>Desligar</button>
      </div>}
      {state === 'needs-install' && <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => setGuide(true)}>Ver como</button>}
      {(state === 'denied' || state === 'unsupported') && <button className="btn" style={{ width: '100%' }} onClick={onClose}>Entendi</button>}
    </Modal>
  );
}
