'use client';
import { useEffect, useState } from 'react';
import Modal from '@/components/Modal';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';

const RE = /^[a-z0-9_]{3,20}$/;
const clean = (v) => v.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Dados da conta: @usuário, e-mail e senha num formulário só.
export default function AccountModal({ username, email, onClose, onDone }) {
  const supabase = createClient();
  const [uname, setUname] = useState(username || '');
  const [mail, setMail] = useState(email || '');
  const [pw, setPw] = useState(false); // bloco de senha aberto
  const [np, setNp] = useState('');
  const [np2, setNp2] = useState('');
  const [cur, setCur] = useState('');
  const [avail, setAvail] = useState(null); // null | 'checking' | 'free' | 'taken'
  const [busy, setBusy] = useState(false);

  const unameChanged = username !== undefined && uname !== username;
  const mailChanged = mail.trim().toLowerCase() !== (email || '').toLowerCase();
  const pwChanged = pw && np.length > 0;
  const needCur = mailChanged || pwChanged;

  useEffect(() => {
    if (!unameChanged || !RE.test(uname)) { setAvail(null); return undefined; }
    setAvail('checking');
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('username_available', { p_name: uname });
      setAvail(data ? 'free' : 'taken');
    }, 350);
    return () => clearTimeout(t);
  }, [uname]);

  async function forgot() {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/redefinir' });
    toast(error ? 'Não rolou. Tenta de novo.' : 'Link no seu e-mail.', error ? 'error' : undefined);
  }

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    if (unameChanged && avail !== 'free') { toast(avail === 'taken' ? 'Esse @ já tem dono.' : 'Usuário: 3 a 20, letras, números e _', 'error'); return; }
    if (mailChanged && !EMAIL_RE.test(mail.trim())) { toast('E-mail estranho. Confere?', 'error'); return; }
    if (pwChanged && np.length < 6) { toast('Senha: mínimo 6.', 'error'); return; }
    if (pwChanged && np !== np2) { toast('As senhas não combinam.', 'error'); return; }
    setBusy(true);
    try {
      if (needCur) {
        const { error } = await supabase.auth.signInWithPassword({ email, password: cur });
        if (error) { toast('Senha atual não bateu.', 'error'); return; }
      }
      let newUser = null;
      if (unameChanged) {
        const { data, error } = await supabase.rpc('change_username', { p_name: uname });
        if (error) throw error;
        if (data === 'taken') { setAvail('taken'); return; }
        if (data !== 'ok') { toast('Usuário inválido.', 'error'); return; }
        newUser = uname;
      }
      if (pwChanged) {
        const { error } = await supabase.auth.updateUser({ password: np });
        if (error) throw error;
      }
      if (mailChanged) {
        const { error } = await supabase.auth.updateUser({ email: mail.trim() });
        if (error) throw error;
        toast('Confirme no link que enviamos pro novo e-mail.');
      } else toast('Salvo!');
      onDone(newUser);
    } catch (err) {
      toast(err?.message || 'Não rolou. Tenta de novo.', 'error');
    } finally { setBusy(false); }
  }

  const dirty = unameChanged || mailChanged || pwChanged;
  const hint = !unameChanged ? '' : avail === 'checking' ? 'Olhando…' : avail === 'free' ? 'Livre!' : avail === 'taken' ? 'Já tem dono.' : !RE.test(uname) ? '3 a 20: letras, números e _' : '';

  return (
    <Modal onClose={onClose}>
      <div className="modal-head"><h2>Dados da conta</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button></div>
      <form onSubmit={save}>
        {username !== undefined && (
          <div className="field">
            <label>Usuário</label>
            <input value={uname} onChange={(e) => setUname(clean(e.target.value))} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
            {hint ? <div className={'faint acc-hint' + (avail === 'free' ? ' good' : avail === 'taken' ? ' bad' : '')}>{hint}</div> : null}
          </div>
        )}
        <div className="field">
          <label>E-mail</label>
          <input type="email" value={mail} onChange={(e) => setMail(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </div>
        <div className="field">
          <label>Senha</label>
          {!pw
            ? <button type="button" className="btn btn-block" onClick={() => setPw(true)}>Trocar senha</button>
            : <div className="grid" style={{ gap: 8 }}>
                <input type="password" value={np} onChange={(e) => setNp(e.target.value)} autoComplete="new-password" placeholder="Nova senha" />
                <input type="password" value={np2} onChange={(e) => setNp2(e.target.value)} autoComplete="new-password" placeholder="Repita a nova" />
              </div>}
        </div>
        {needCur && (
          <div className="field">
            <label>Senha atual</label>
            <input type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" />
            <button type="button" className="acc-link" onClick={forgot}>Esqueci a senha</button>
          </div>
        )}
        <button className="btn btn-primary btn-block" disabled={busy || !dirty || (needCur && !cur)}>Salvar</button>
      </form>
    </Modal>
  );
}
