'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { TERMS_VERSION } from '@/lib/legal';

function traduzErro(msg) {
  const map = {
    'Invalid login credentials': 'Usuário/e-mail ou senha inválidos.',
    'User already registered': 'Já existe uma conta com esse e-mail.',
    'Password should be at least 6 characters': 'A senha precisa ter pelo menos 6 caracteres.',
    'Email not confirmed': 'Confirme seu e-mail antes de entrar. Veja sua caixa de entrada.',
  };
  return map[msg] || msg;
}

export default function LoginPage() {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [agree, setAgree] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    if (mode === 'signin') {
      let error = null;
      const id = email.trim();
      if (/^[^@\s]+@[^@\s]+$/.test(id)) {
        ({ error } = await supabase.auth.signInWithPassword({ email: id, password }));
      } else {
        // entrar pelo @usuário: a função resolve o e-mail no servidor
        try {
          const r = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/functions/v1/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '' },
            body: JSON.stringify({ identifier: id, password }),
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) error = { message: j.error === 'unconfirmed' ? 'Email not confirmed' : 'Invalid login credentials' };
          else ({ error } = await supabase.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token }));
        } catch { error = { message: 'Sem conexão. Tente de novo.' }; }
      }
      if (error) {
        setError(traduzErro(error.message));
      } else {
        // só aceita caminhos internos (evita redirecionar para outro site)
        const next = new URLSearchParams(window.location.search).get('next') || '';
        router.push(next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
        router.refresh();
      }
    } else {
      if (!agree) { setError('Marque a caixa para criar a conta.'); setLoading(false); return; }
      const { error } = await supabase.auth.signUp({ email, password, options: { data: { terms_version: TERMS_VERSION } } });
      if (error) {
        setError(traduzErro(error.message));
      } else {
        setInfo('Conta criada! Se pedirmos confirmação, confira seu e-mail antes de entrar.');
        setMode('signin');
      }
    }
    setLoading(false);
  }

  async function forgot() {
    const id = email.trim();
    if (!/^[^@\s]+@[^@\s]+$/.test(id)) { setError('Digite seu e-mail no campo de cima.'); return; }
    setError(''); setLoading(true);
    await supabase.auth.resetPasswordForEmail(id, { redirectTo: window.location.origin + '/redefinir' });
    setLoading(false);
    setInfo('Se o e-mail existir, o link chegou lá.');
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-plate" style={{ width: 48, height: 48 }} />
          <h1 style={{ margin: 0, fontSize: 26 }}>Ferro & Ficha</h1>
          <span className="faint">{mode === 'signin' ? 'Entre para ver seus treinos' : 'Crie sua conta'}</span>
        </div>

        {error && <div className="auth-error">{error}</div>}
        {info && <div className="auth-info">{info}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>{mode === 'signin' ? 'E-mail ou @usuário' : 'E-mail'}</label>
            {mode === 'signin'
              ? <input required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com ou @usuario" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" autoComplete="username" />
              : <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />}
          </div>
          <div className="field">
            <label>Senha</label>
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="mínimo 6 caracteres" />
          </div>
          {mode === 'signup' && (
            <label className="terms-check" style={{ marginBottom: 12 }}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>Li e concordo com os <a href="/termos" target="_blank" rel="noopener noreferrer">Termos</a> e a <a href="/privacidade" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>.</span>
            </label>
          )}
          {mode === 'signin' && <button type="button" className="acc-link" style={{ marginBottom: 12 }} onClick={forgot}>Esqueci a senha</button>}
          <button className="btn btn-primary btn-block" disabled={loading} type="submit">
            {loading ? 'Aguarde...' : mode === 'signin' ? 'Entrar' : 'Criar conta'}
          </button>
        </form>

        <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setInfo(''); }}>
            {mode === 'signin' ? 'Não tem conta? Criar uma' : 'Já tem conta? Entrar'}
          </button>
        </div>
      </div>
    </div>
  );
}
