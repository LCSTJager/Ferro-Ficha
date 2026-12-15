'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import InstallGuide from '@/components/InstallGuide';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';
import { pushState, enablePush, disablePush, sendTestPush } from '@/lib/push';

// Perfil > Avisos: liga/desliga o push neste aparelho e testa.
export default function PushCard() {
  const [supabase] = useState(() => createClient());
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);

  useEffect(() => { pushState().then(setState).catch(() => setState('unsupported')); }, []);
  if (!state || state === 'unsupported') return null;

  async function turnOn() {
    setBusy(true);
    try { setState(await enablePush(supabase)); } catch { toast('Não deu pra ligar. Tente de novo.', 'error'); }
    setBusy(false);
  }
  async function turnOff() {
    setBusy(true);
    try { setState(await disablePush(supabase)); } catch { toast('Não deu pra desligar.', 'error'); }
    setBusy(false);
  }
  async function test() {
    setBusy(true);
    try { await sendTestPush(supabase); toast('Aviso a caminho...'); } catch { toast('Não deu pra testar.', 'error'); }
    setTimeout(() => setBusy(false), 1500);
  }

  const sub = {
    'needs-install': 'Instale o app primeiro.',
    off: 'Ficha nova, comentário e um empurrão quando você sumir.',
    on: 'Ligados aqui.',
    denied: 'Bloqueados. Libere nos ajustes do aparelho.',
  }[state];

  return (
    <div className="card push-card" style={{ marginBottom: 14 }}>
      <div className="push-head">
        <span className="ib-ic"><Icon name="bell" size={18} /></span>
        <div className="main"><h3>Avisos</h3><div className="faint" style={{ fontSize: 13 }}>{sub}</div></div>
      </div>
      <div className="push-actions">
        {state === 'needs-install' && <button className="btn btn-sm btn-primary" onClick={() => setGuide(true)}>Ver como</button>}
        {state === 'off' && <button className="btn btn-sm btn-primary" disabled={busy} onClick={turnOn}>Ativar</button>}
        {state === 'on' && <>
          <button className="btn btn-sm" disabled={busy} onClick={test}>Testar</button>
          <button className="btn btn-sm" disabled={busy} onClick={turnOff}>Desligar</button>
        </>}
      </div>
      {guide && <InstallGuide onClose={() => setGuide(false)} />}
    </div>
  );
}
