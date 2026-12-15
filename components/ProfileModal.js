'use client';
import { cardTint } from '@/lib/cardColor';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { SkeletonProfile, SkeletonRows } from '@/components/Skeleton';
import Avatar from '@/components/Avatar';
import Modal from '@/components/Modal';
import ProfileCard from '@/components/ProfileCard';
import { toast } from '@/lib/toast';
import { basicProfiles } from '@/lib/people';
import { fmtKg, fmtVolume, lastTrainedText } from '@/lib/profile';

// Navegação em pilha dentro de um modal, como no Instagram:
// perfil -> lista de seguidores/seguindo -> perfil de outra pessoa -> ...
// `start` = { type: 'profile', userId } ou { type: 'list', userId, kind }
export default function ProfileModal({ supabase, meId, hasProfile, start, onClose, onChanged }) {
  const [stack, setStack] = useState([start]);
  const top = stack[stack.length - 1];
  const push = (s) => setStack((st) => [...st, s]);
  const back = () => setStack((st) => st.slice(0, -1));

  return (
    <Modal onClose={onClose}>
      <div className="modal-head">
        {stack.length > 1
          ? <button className="icon-btn" onClick={back} aria-label="Voltar"><Icon name="back" /></button>
          : <span />}
        <h2>{top.type === 'list' ? (top.kind === 'followers' ? 'Seguidores' : 'Seguindo') : 'Perfil'}</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button>
      </div>
      {top.type === 'profile'
        ? <ProfileScreen key={'p' + top.userId} supabase={supabase} meId={meId} hasProfile={hasProfile} userId={top.userId} push={push} onChanged={onChanged} />
        : <ListScreen key={'l' + top.userId + top.kind} supabase={supabase} meId={meId} hasProfile={hasProfile} userId={top.userId} kind={top.kind} push={push} onChanged={onChanged} />}
    </Modal>
  );
}

// Seguir: o servidor decide se vira "seguindo" ou "pendente" (perfil privado). Devolve o status.
async function setFollow(supabase, meId, target, follow) {
  if (!follow) {
    const { error } = await supabase.from('follows').delete().eq('follower_id', meId).eq('followee_id', target);
    return { error, status: null };
  }
  const { data, error } = await supabase.from('follows').insert({ followee_id: target }).select('status').single();
  return { error, status: data?.status || 'accepted' };
}

function ProfileScreen({ supabase, meId, hasProfile, userId, push, onChanged }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ data: p, error }, { data: soc }] = await Promise.all([
        supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
        supabase.rpc('profile_social', { p_user: userId }),
      ]);
      if (!alive) return;
      if (error) { toast('Não consegui abrir esse perfil.', 'error'); setData(false); return; }
      let profile = p;
      let locked = false;
      if (!profile) { // perfil privado de quem você ainda não segue: só o básico
        [profile] = await basicProfiles(supabase, [userId]);
        locked = true;
        if (!alive) return;
      }
      if (!profile) { toast('Não consegui abrir esse perfil.', 'error'); setData(false); return; }
      setData({ profile, locked, followers: Number(soc?.[0]?.followers || 0), following: Number(soc?.[0]?.following || 0), iFollow: !!soc?.[0]?.i_follow, iPending: !!soc?.[0]?.i_pending });
    })();
    return () => { alive = false; };
  }, [userId]);

  if (data === null) return <SkeletonProfile />;
  if (data === false) return <div className="empty">Perfil indisponível.</div>;

  const { profile } = data;
  const prs = Array.isArray(profile.prs) ? profile.prs : [];

  async function toggle() {
    if (!hasProfile) { toast('Crie seu perfil para seguir outras pessoas.', 'error'); return; }
    setBusy(true);
    const undo = data.iFollow || data.iPending;
    const { error, status } = await setFollow(supabase, meId, userId, !undo);
    setBusy(false);
    if (error) { toast('Erro: ' + error.message, 'error'); return; }
    if (undo) setData((d) => ({ ...d, iFollow: false, iPending: false, followers: d.followers - (d.iFollow ? 1 : 0) }));
    else if (status === 'pending') { setData((d) => ({ ...d, iPending: true })); toast('Pedido enviado.'); }
    else setData((d) => ({ ...d, iFollow: true, followers: d.followers + 1 }));
    onChanged?.();
  }

  const tint = cardTint(profile.card_colors);
  return (
    <>
      <div className={'profile-tint' + (tint ? ' ' + tint.className : '')} style={tint?.style}>
      <div className="profile-head">
        <Avatar url={profile.avatar_url} name={profile.display_name} size={84} />
        <h2>{profile.display_name}</h2>
        <div className="faint">@{profile.username}</div>
        {profile.bio ? <div style={{ fontSize: 14 }}>{profile.bio}</div> : null}
        <div className="follow-counts">
          <button disabled={data.locked} onClick={() => push({ type: 'list', userId, kind: 'followers' })}><b>{data.followers}</b> seguidores</button>
          <button disabled={data.locked} onClick={() => push({ type: 'list', userId, kind: 'following' })}><b>{data.following}</b> seguindo</button>
        </div>
      </div>
      {data.locked ? (
        <div className="locked-box"><Icon name="lock" size={22} /><b>Perfil privado</b><span className="faint">Peça para seguir e veja os recordes.</span></div>
      ) : (<>
      <div className="mini-stats">
        <div><div className="n">{profile.sessions_count}</div><div className="l">Treinos</div></div>
        <div><div className="n">{fmtVolume(profile.total_volume)}</div><div className="l">Volume</div></div>
        <div><div className="n" style={{ fontSize: 12 }}>{lastTrainedText(profile.last_session_at).replace('Treinou ', '')}</div><div className="l">Treinou</div></div>
      </div>
      <h3 style={{ margin: '0 0 8px', fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Recordes em destaque</h3>
      {prs.length ? prs.map((p) => (
        <div className="pr-row" key={p.name}><Icon name="trophy" size={16} /><span>{p.name}</span><span className="kg">{fmtKg(p.kg)}</span></div>
      )) : <div className="faint" style={{ fontSize: 13, marginBottom: 8 }}>Ainda sem recordes registrados.</div>}
      </>)}
      </div>
      {userId !== meId && (
        <button className={'btn btn-block ' + (data.iFollow || data.iPending ? '' : 'btn-primary')} style={{ marginTop: 14 }} disabled={busy} onClick={toggle}>
          {data.iFollow ? 'Deixar de seguir' : data.iPending ? 'Cancelar pedido' : profile.is_private ? 'Pedir para seguir' : 'Seguir'}
        </button>
      )}
    </>
  );
}

function ListScreen({ supabase, meId, hasProfile, userId, kind, push, onChanged }) {
  const [rows, setRows] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase.rpc('follow_list', { p_user: userId, p_kind: kind });
      if (!alive) return;
      if (error) { toast('Erro ao carregar a lista: ' + error.message, 'error'); setRows([]); return; }
      setRows(data || []);
    })();
    return () => { alive = false; };
  }, [userId, kind]);

  async function toggle(e, r) {
    e.stopPropagation();
    if (!hasProfile) { toast('Crie seu perfil para seguir outras pessoas.', 'error'); return; }
    setBusyId(r.user_id);
    const undo = r.i_follow || r.i_pending;
    const { error, status } = await setFollow(supabase, meId, r.user_id, !undo);
    setBusyId(null);
    if (error) { toast('Erro: ' + error.message, 'error'); return; }
    if (!undo && status === 'pending') toast('Pedido enviado.');
    setRows((rs) => rs.map((x) => (x.user_id === r.user_id
      ? { ...x, i_follow: !undo && status !== 'pending', i_pending: !undo && status === 'pending' } : x)));
    onChanged?.();
  }

  if (rows === null) return <SkeletonRows rows={4} avatar />;
  if (!rows.length) {
    const mine = userId === meId;
    return (
      <div className="empty">
        <div className="big"><Icon name="users" size={38} /></div>
        {kind === 'followers'
          ? (mine ? 'Ninguém te segue ainda. Passe seu @usuário para os amigos.' : 'Ninguém segue essa pessoa ainda.')
          : (mine ? 'Você ainda não segue ninguém. Que tal buscar amigos?' : 'Essa pessoa ainda não segue ninguém.')}
      </div>
    );
  }
  return (
    <div className="grid" style={{ gap: 8 }}>
      {rows.map((r) => (
        <ProfileCard
          key={r.user_id}
          profile={r}
          onClick={() => push({ type: 'profile', userId: r.user_id })}
          action={r.is_me ? null : (
            <button className={'btn btn-sm ' + (r.i_follow || r.i_pending ? '' : 'btn-primary')} disabled={busyId === r.user_id} onClick={(e) => toggle(e, r)}>
              {r.i_follow ? 'Seguindo' : r.i_pending ? 'Solicitado' : 'Seguir'}
            </button>
          )}
        />
      ))}
    </div>
  );
}
