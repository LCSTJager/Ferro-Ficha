'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

// Destino do link "Esqueci a senha": a sessão do link chega pela URL; aqui a pessoa escolhe a nova.
export default function RedefinirPage() {
  const supabase = createClient();
  const router = useRouter();
  const [ready, setReady] = useState(null); // null = olhando, true, false = link vencido
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const { data: sub } = supabase.auth.onAuthStateChange((ev, s) => { if (alive && s) setReady(true); });
    let tries = 0;
    const tick = async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      if (data?.session) setReady(true);
      else if (++tries < 8) setTimeout(tick, 400);
      else setReady(false);
    };
    tick();
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  async function save(e) {
    e.preventDefault();
    if (p1.length < 6) { setError('Mínimo 6 caracteres.'); return; }
    if (p1 !== p2) { setError('As senhas não combinam.'); return; }
    setBusy(true); setError('');
    const { error } = await supabase.auth.updateUser({ password: p1 });
    setBusy(false);
    if (error) { setError(error.message); return; }
    router.push('/dashboard');
    router.refresh();
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-plate" style={{ width: 48, height: 48 }} />
          <h1 style={{ margin: 0, fontSize: 26 }}>Senha nova</h1>
        </div>
        {error && <div className="auth-error">{error}</div>}
        {ready === false ? (
          <>
            <div className="auth-error">Link vencido. Peça outro.</div>
            <a className="btn btn-block" href="/login">Voltar</a>
          </>
        ) : (
          <form onSubmit={save}>
            <div className="field"><label>Nova senha</label><input type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} placeholder="mínimo 6" /></div>
            <div className="field"><label>Repita</label><input type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} /></div>
            <button className="btn btn-primary btn-block" disabled={busy || !ready}>{ready ? 'Salvar' : 'Aguarde...'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
