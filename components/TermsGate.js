'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { clearCache } from '@/lib/cache';
import { toast } from '@/lib/toast';
import { TERMS_VERSION, APP_NAME } from '@/lib/legal';

const KEY = 'ferroficha_terms_ok';

// Trava o app até a pessoa aceitar a versão atual dos termos (quem já aceitou nem vê).
export default function TermsGate() {
  const [supabase] = useState(() => createClient());
  const router = useRouter();
  const [need, setNeed] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const user = data?.session?.user;
        if (!user) return;
        const tag = user.id + ':' + TERMS_VERSION;
        if (localStorage.getItem(KEY) === tag) return;
        const { data: row, error } = await supabase.from('user_consents').select('terms_version').eq('user_id', user.id).maybeSingle();
        if (error) return; // sem rede: não trava o app
        if (row?.terms_version === TERMS_VERSION) { localStorage.setItem(KEY, tag); return; }
        // aceitou no cadastro (marcou a caixa): só registra
        if (user.user_metadata?.terms_version === TERMS_VERSION) {
          await supabase.rpc('accept_terms', { p_version: TERMS_VERSION });
          localStorage.setItem(KEY, tag);
          return;
        }
        if (alive) setNeed(true);
      } catch { /* silencioso */ }
    })();
    return () => { alive = false; };
  }, []);

  async function accept() {
    setBusy(true);
    const { error } = await supabase.rpc('accept_terms', { p_version: TERMS_VERSION });
    if (error) { setBusy(false); toast('Não deu pra salvar. Tente de novo.', 'error'); return; }
    try {
      const { data } = await supabase.auth.getSession();
      localStorage.setItem(KEY, data.session.user.id + ':' + TERMS_VERSION);
    } catch { /* ok */ }
    setNeed(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
    clearCache();
    router.push('/login');
    router.refresh();
  }

  if (!need) return null;
  return (
    <div className="terms-gate" role="dialog" aria-modal="true">
      <div className="terms-card">
        <h2>Antes de continuar</h2>
        <p className="faint">Para usar o {APP_NAME}, concorde com as regras da casa.</p>
        <div className="terms-links">
          <a href="/termos" target="_blank" rel="noopener noreferrer">Termos de Uso</a>
          <a href="/privacidade" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>
        </div>
        <label className="terms-check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>Li e concordo com os termos e a política.</span>
        </label>
        <button className="btn btn-primary btn-block" disabled={!agree || busy} onClick={accept}>Continuar</button>
        <button className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={signOut}>Sair</button>
      </div>
    </div>
  );
}
