'use client';
import { useEffect, useState } from 'react';
import Modal from '@/components/Modal';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';

const RE = /^[a-z0-9_]{3,20}$/;
const clean = (v) => v.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);

// kind: 'username' | 'email' | 'password'
export default function AccountModal({ kind, current, email, onClose, onDone }) {
  const supabase = createClient();
  const [value, setValue] = useState(kind === 'username' ? current || '' : '');
  const [value2, setValue2] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [avail, setAvail] = useState(null); // null | 'checking' | 'free' | 'taken' | 'same'

  useEffect(() => {
    if (kind !== 'username') return undefined;
    if (!RE.test(value)) { setAvail(null); return undefined; }
    if (value === current) { setAvail('same'); return undefined; }
    setAvail('checking');
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('username_available', { p_name: value });
      setAvail(data ? 'free' : 'taken');
    }, 350);
    return () => clearTimeout(t);
  }, [value]);

  async function checkPassword() {
    const { error } = await supabase.auth.signInWithPassword({ email, password: pass });
    if (error) { toast('Senha atual não bateu.', 'error'); return false; }
    return true;
  }

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (kind === 'username') {
        const { data, error } = await supabase.rpc('change_username', { p_name: value });
        if (error) throw error;
        if (data === 'taken') { setAvail('taken'); return; }
        if (data !== 'ok') { toast(data === 'noprofile' ? 'Crie seu perfil primeiro.' : 'Usuário inválido.', 'error'); return; }
        toast('Agora você é @' + value + '.');
        onDone(value);
      } else if (kind === 'email') {
        const next = value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next)) { toast('E-mail estranho. Confere?', 'error'); return; }
        if (!(await checkPassword())) return;
        const { error } = await supabase.auth.updateUser({ email: next });
        if (error) throw error;
        toast('Link enviado! Confirme no novo e-mail.');
        onDone();
      } else {
        if (value.length < 6) { toast('Mínimo 6 caracteres.', 'error'); return; }
        if (value !== value2) { toast('As senhas não combinam.', 'error'); return; }
        if (!(await checkPassword())) return;
        const { error } = await supabase.auth.updateUser({ password: value });
        if (error) throw error;
        toast('Senha nova no ar.');
        onDone();
      }
    } catch (err) {
      toast(err?.message || 'Não rolou. Tenta de novo.', 'error');
    } finally { setBusy(false); }
  }

  const title = { username: '@usuário', email: 'E-mail', password: 'Senha' }[kind];
  const ok = kind === 'username' ? avail === 'free' : kind === 'email' ? value.trim() && pass : value && value2 && pass;

  return (
    <Modal onClose={onClose}>
      <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button></div>
      <form onSubmit={save}>
        {kind === 'username' && (
          <div className="field">
            <label>Novo @</label>
            <input value={value} onChange={(e) => setValue(clean(e.target.value))} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="gui_treina" autoFocus />
            <div className={'faint acc-hint' + (avail === 'free' ? ' good' : avail === 'taken' ? ' bad' : '')}>
              {avail === 'checking' ? 'Olhando…' : avail === 'free' ? 'Livre!' : avail === 'taken' ? 'Já tem dono.' : avail === 'same' ? 'É o seu atual.' : '3 a 20: letras, números e _'}
            </div>
          </div>
        )}
        {kind === 'email' && (
          <div className="field"><label>Novo e-mail</label>
            <input type="email" value={value} onChange={(e) => setValue(e.target.value)} autoCapitalize="none" placeholder="novo@email.com" autoFocus /></div>
        )}
        {kind === 'password' && <>
          <div className="field"><label>Nova senha</label>
            <input type="password" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="new-password" placeholder="mínimo 6" autoFocus /></div>
          <div className="field"><label>Repita</label>
            <input type="password" value={value2} onChange={(e) => setValue2(e.target.value)} autoComplete="new-password" /></div>
        </>}
        {kind !== 'username' && (
          <div className="field"><label>Senha atual</label>
            <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" /></div>
        )}
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy || !ok}>Salvar</button>
      </form>
    </Modal>
  );
}
