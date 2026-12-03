'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import Modal from '@/components/Modal';
import ProfileCard from '@/components/ProfileCard';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';
import { fmtKg, fmtVolume, lastTrainedText } from '@/lib/profile';

export default function SocialPage() {
  const supabase = createClient();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [meId, setMeId] = useState(null);
  const [hasProfile, setHasProfile] = useState(false);
  const [following, setFollowing] = useState([]); // perfis completos de quem eu sigo
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null); // null = sem busca
  const [searching, setSearching] = useState(false);
  const [view, setView] = useState(null); // { profile, followers, following, iFollow }
  const [busy, setBusy] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth?.user?.id;
      setMeId(uid);
      const { data: mine } = await supabase.from('profiles').select('user_id').eq('user_id', uid).maybeSingle();
      setHasProfile(!!mine);
      const { data, error } = await supabase
        .from('follows')
        .select('followee_id, profile:profiles!followee_id(user_id,username,display_name,avatar_url,bio,prs,sessions_count,total_volume,last_session_at)')
        .eq('follower_id', uid);
      if (error) throw error;
      setFollowing((data || []).map((r) => r.profile).filter(Boolean));
    } catch (err) {
      toast('Erro ao carregar: ' + (err.message || 'tente recarregar.'), 'error');
    }
    setLoading(false);
  }

  async function search(e) {
    e?.preventDefault();
    const q = query.trim();
    if (q.length < 2) { toast('Digite pelo menos 2 letras.', 'error'); return; }
    setSearching(true);
    const { data, error } = await supabase.rpc('search_profiles', { p_query: q });
    setSearching(false);
    if (error) { toast('Erro na busca: ' + error.message, 'error'); return; }
    setResults(data || []);
  }

  async function openProfile(userId) {
    const [{ data: p, error }, { data: soc }] = await Promise.all([
      supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
      supabase.rpc('profile_social', { p_user: userId }),
    ]);
    if (error || !p) { toast('Não consegui abrir esse perfil.', 'error'); return; }
    setView({ profile: p, followers: Number(soc?.[0]?.followers || 0), following: Number(soc?.[0]?.following || 0), iFollow: !!soc?.[0]?.i_follow });
  }

  async function toggleFollow() {
    if (!hasProfile) { toast('Crie seu perfil para seguir outras pessoas.', 'error'); return; }
    setBusy(true);
    const target = view.profile.user_id;
    const { error } = view.iFollow
      ? await supabase.from('follows').delete().eq('follower_id', meId).eq('followee_id', target)
      : await supabase.from('follows').insert({ followee_id: target });
    setBusy(false);
    if (error) { toast('Erro: ' + error.message, 'error'); return; }
    setView((v) => ({ ...v, iFollow: !v.iFollow, followers: v.followers + (v.iFollow ? -1 : 1) }));
    load();
  }

  if (loading) return <div className="empty">Carregando...</div>;

  const prs = Array.isArray(view?.profile.prs) ? view.profile.prs : [];

  return (
    <div>
      <div className="section-title"><h2>Social</h2></div>

      {!hasProfile && (
        <div className="card" style={{ marginBottom: 14 }}>
          <p style={{ margin: '0 0 10px' }}>Para seguir e ser encontrado, crie seu perfil primeiro.</p>
          <button className="btn btn-primary" onClick={() => router.push('/perfil')}>Criar perfil</button>
        </div>
      )}

      <form onSubmit={search} className="row" style={{ marginBottom: 14 }}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome ou @usuário" />
        <button className="btn btn-primary" disabled={searching}><Icon name="search" /> Buscar</button>
      </form>

      {results && (
        <div style={{ marginBottom: 18 }}>
          <div className="section-title"><h2>Resultados</h2><button className="btn btn-sm btn-ghost" onClick={() => { setResults(null); setQuery(''); }}>Limpar</button></div>
          {!results.length ? <div className="empty">Ninguém encontrado com esse nome.</div> : (
            <div className="grid" style={{ gap: 8 }}>
              {results.map((r) => (
                <div key={r.user_id} className="list-item" style={{ cursor: 'pointer' }} onClick={() => openProfile(r.user_id)}>
                  <Avatar url={r.avatar_url} name={r.display_name} size={44} />
                  <div className="main"><h3>{r.display_name}</h3><div className="faint" style={{ fontSize: 12 }}>@{r.username}</div></div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="section-title"><h2>Seguindo</h2></div>
      {!following.length ? (
        <div className="empty"><div className="big"><Icon name="users" size={38} /></div>Você ainda não segue ninguém. Busque um amigo pelo nome ou @usuário.</div>
      ) : (
        <div className="grid" style={{ gap: 8 }}>
          {following.map((p) => <ProfileCard key={p.user_id} profile={p} onClick={() => openProfile(p.user_id)} />)}
        </div>
      )}

      {view && (
        <Modal onClose={() => setView(null)}>
          <div className="modal-head"><h2>Perfil</h2><button className="icon-btn" onClick={() => setView(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="profile-head">
            <Avatar url={view.profile.avatar_url} name={view.profile.display_name} size={84} />
            <h2>{view.profile.display_name}</h2>
            <div className="faint">@{view.profile.username}</div>
            {view.profile.bio ? <div style={{ fontSize: 14 }}>{view.profile.bio}</div> : null}
            <div className="faint" style={{ fontSize: 12 }}>{view.followers} seguidores · {view.following} seguindo</div>
          </div>
          <div className="mini-stats">
            <div><div className="n">{view.profile.sessions_count}</div><div className="l">Treinos</div></div>
            <div><div className="n">{fmtVolume(view.profile.total_volume)}</div><div className="l">Volume total</div></div>
            <div><div className="n" style={{ fontSize: 12 }}>{lastTrainedText(view.profile.last_session_at).replace('Treinou ', '')}</div><div className="l">Último treino</div></div>
          </div>
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Recordes em destaque</h3>
          {prs.length ? prs.map((p) => (
            <div className="pr-row" key={p.name}><Icon name="trophy" size={16} /><span>{p.name}</span><span className="kg">{fmtKg(p.kg)}</span></div>
          )) : <div className="faint" style={{ fontSize: 13, marginBottom: 8 }}>Ainda sem recordes registrados.</div>}
          {view.profile.user_id !== meId && (
            <button className={'btn btn-block ' + (view.iFollow ? '' : 'btn-primary')} style={{ marginTop: 14 }} disabled={busy} onClick={toggleFollow}>
              {view.iFollow ? 'Deixar de seguir' : 'Seguir'}
            </button>
          )}
        </Modal>
      )}
    </div>
  );
}
