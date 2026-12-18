'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import PushModal from '@/components/PushModal';
import AccountModal from '@/components/AccountModal';
import { createClient } from '@/lib/supabase/client';
import { clearCache, put } from '@/lib/cache';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';
import { cleanOldAvatars } from '@/lib/profile';
import { pushState } from '@/lib/push';
import { loadRequests, acceptRequest, declineRequest } from '@/lib/requests';

function Row({ icon, title, sub, onClick, right, danger }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={'cfg-row' + (danger ? ' danger' : '')} onClick={onClick}>
      <span className="ib-ic"><Icon name={icon} size={18} /></span>
      <span className="cfg-text"><b>{title}</b>{sub ? <span>{sub}</span> : null}</span>
      {right !== undefined ? right : onClick ? <Icon name="back" size={16} className="chev" /> : null}
    </Tag>
  );
}

function Switch({ on, onChange, label, disabled }) {
  return (
    <span role="switch" aria-checked={on} aria-label={label} tabIndex={0} className={'switch' + (on ? ' on' : '') + (disabled ? ' disabled' : '')}
      onClick={(e) => { e.stopPropagation(); if (!disabled) onChange(!on); }}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !disabled) { e.preventDefault(); onChange(!on); } }}><i /></span>
  );
}

export default function ConfiguracoesPage() {
  const supabase = createClient();
  const router = useRouter();
  const [me, setMe] = useState(null); // { id, email }
  const [profile, setProfile] = useState(undefined); // undefined = carregando, null = sem perfil
  const [requests, setRequests] = useState([]);
  const [light, setLight] = useState(false);
  const [skin, setSkin] = useState('');
  const [pushOpen, setPushOpen] = useState(false);
  const [acc, setAcc] = useState(false);
  const [pushSt, setPushSt] = useState(null);
  const [savingPriv, setSavingPriv] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setLight(document.documentElement.getAttribute('data-theme') === 'light');
    setSkin(document.documentElement.getAttribute('data-skin') || '');
    (async () => {
      const { data } = await supabase.auth.getSession();
      const u = data?.session?.user;
      if (!u) return;
      setMe({ id: u.id, email: u.email });
      const { data: p } = await supabase.from('profiles').select('user_id,is_private,username').eq('user_id', u.id).maybeSingle();
      setProfile(p || null);
      setRequests(await loadRequests(supabase).catch(() => []));
    })();
    pushState().then(setPushSt).catch(() => setPushSt('unsupported'));
  }, []);

  function pickSkin(v) {
    setSkin(v);
    if (v) document.documentElement.setAttribute('data-skin', v);
    else document.documentElement.removeAttribute('data-skin');
    try { v ? localStorage.setItem('ferroficha_skin', v) : localStorage.removeItem('ferroficha_skin'); } catch { /* ok */ }
    window.dispatchEvent(new Event('ff-skin'));
  }

  function toggleTheme(next) {
    setLight(next);
    const t = next ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('ferroficha_theme', t); } catch { /* ok */ }
  }

  async function setPrivate(next) {
    setSavingPriv(true);
    const { error } = await supabase.from('profiles').update({ is_private: next, updated_at: new Date().toISOString() }).eq('user_id', me.id);
    setSavingPriv(false);
    if (error) { toast('Não deu pra mudar. Tente de novo.', 'error'); return; }
    setProfile((p) => ({ ...p, is_private: next }));
    put('perfil', null);
    if (!next) setRequests([]); // virou público: pedidos foram aceitos
    toast(next ? 'Perfil privado.' : 'Perfil público.');
  }

  async function answer(r, ok) {
    const { error } = ok ? await acceptRequest(supabase, r.follower_id, me.id) : await declineRequest(supabase, r.follower_id, me.id);
    if (error) { toast('Não deu pra responder.', 'error'); return; }
    setRequests((list) => list.filter((x) => x.follower_id !== r.follower_id));
    put('perfil', null);
    toast(ok ? `${r.who.display_name} agora te segue.` : 'Pedido recusado.');
  }

  async function signOut() {
    await supabase.auth.signOut();
    clearCache();
    router.push('/login');
    router.refresh();
  }

  async function deleteAccount() {
    const ok = await confirmDialog({
      title: 'Excluir minha conta?',
      message: 'Tudo some: fichas, treinos, foto, seguidores. Sem volta. Faça o backup antes.',
      confirmLabel: 'Excluir tudo',
      danger: true,
      typeToConfirm: 'EXCLUIR',
    });
    if (!ok) return;
    setDeleting(true);
    try {
      if (me?.id) await cleanOldAvatars(supabase, me.id, null); // fotos primeiro: depois da conta, não há mais permissão
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw error;
      try { localStorage.clear(); } catch { /* ok */ }
      await supabase.auth.signOut();
      clearCache();
      router.push('/login');
      router.refresh();
    } catch (e) {
      setDeleting(false);
      toast('Não consegui excluir a conta: ' + (e.message || 'erro desconhecido'), 'error');
    }
  }

  const pushText = { on: 'Ligados', off: 'Desligados', denied: 'Bloqueados', 'needs-install': 'Instale o app', unsupported: 'Indisponível' }[pushSt] || '';

  return (
    <div className="settings-page">
      <div className="section-title"><h2>Configurações</h2></div>

      {requests.length > 0 && (
        <div className="cfg-group">
          <div className="cfg-label">Pedidos para te seguir · {requests.length}</div>
          <div className="card" style={{ padding: 8 }}>
            {requests.map((r) => (
              <div className="req-row" key={r.follower_id}>
                <Avatar url={r.who.avatar_url} name={r.who.display_name} size={40} />
                <div className="main"><b>{r.who.display_name}</b><span className="faint">@{r.who.username}</span></div>
                <button className="btn btn-sm btn-primary" onClick={() => answer(r, true)}>Aceitar</button>
                <button className="btn btn-sm" onClick={() => answer(r, false)}>Recusar</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="cfg-group">
        <div className="cfg-label">Conta</div>
        <div className="card cfg-card">
          <Row icon="user" title="Dados da conta" sub={profile ? '@' + profile.username : me?.email} onClick={() => setAcc(true)} />
          <Row icon="logout" title="Sair" onClick={signOut} />
        </div>
      </div>

      {profile ? (
        <div className="cfg-group">
          <div className="cfg-label">Privacidade</div>
          <div className="card cfg-card">
            <Row icon="lock" title="Perfil privado" sub="Você aprova quem te segue." right={<Switch on={!!profile.is_private} label="Perfil privado" disabled={savingPriv} onChange={setPrivate} />} />
          </div>
        </div>
      ) : null}

      <div className="cfg-group">
        <div className="cfg-label">App</div>
        <div className="card cfg-card">
          <Row icon="bell" title="Avisos" sub={pushText} onClick={() => setPushOpen(true)} />
          <Row icon={light ? 'sun' : 'moon'} title="Tema claro" right={<Switch on={light} label="Tema claro" onChange={toggleTheme} />} />
          <Row icon="sparkles" title="Visual" sub="Beta" right={
            <select className="skin-pick" aria-label="Visual" value={skin} onChange={(e) => pickSkin(e.target.value)}>
              <option value="">Padrão</option>
              <option value="glass">Liquid Glass</option>
              <option value="brutal">Brutal</option>
              <option value="clay">Argila</option>
              <option value="swiss">Suíço</option>
            </select>} />
          <Row icon="database" title="Dados" sub="Backup e importar" onClick={() => router.push('/data')} />
        </div>
      </div>

      <div className="cfg-group">
        <div className="cfg-label">Legal</div>
        <div className="card cfg-card">
          <Row icon="clipboard" title="Termos de Uso" onClick={() => router.push('/termos')} />
          <Row icon="lock" title="Política de Privacidade" onClick={() => router.push('/privacidade')} />
        </div>
      </div>

      <div className="cfg-group">
        <div className="cfg-label">Zona de perigo</div>
        <div className="card cfg-card">
          <Row icon="trash" title={deleting ? 'Excluindo...' : 'Excluir minha conta'} sub="Sem volta." danger onClick={deleting ? undefined : deleteAccount} />
        </div>
      </div>

      {pushOpen && <PushModal onClose={() => { setPushOpen(false); pushState().then(setPushSt).catch(() => {}); }} />}
      {acc ? <AccountModal username={profile?.username} email={me?.email} onClose={() => setAcc(false)} onDone={(u) => { if (u) { setProfile((p) => ({ ...p, username: u })); put('perfil', null); } setAcc(false); }} /> : null}
</div>
  );
}
