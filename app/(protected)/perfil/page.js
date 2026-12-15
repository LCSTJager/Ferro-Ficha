'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { SkeletonProfile } from '@/components/Skeleton';
import Avatar from '@/components/Avatar';
import PushModal from '@/components/PushModal';
import MoreMenu from '@/components/MoreMenu';
import { cardTint } from '@/lib/cardColor';
import ProfileEditor from '@/components/ProfileEditor';
import ProfileModal from '@/components/ProfileModal';
import CoachingSection from '@/components/CoachingSection';
import { createClient } from '@/lib/supabase/client';
import { clearCache, peek, put } from '@/lib/cache';
import { toast } from '@/lib/toast';
import { fmtKg, fmtVolume, lastTrainedText } from '@/lib/profile';

export default function PerfilPage() {
  const supabase = createClient();
  const router = useRouter();
  const cached = peek('perfil');
  const [loading, setLoading] = useState(!cached);
  const [profile, setProfile] = useState(cached?.profile ?? null);
  const [social, setSocial] = useState(cached?.social || { followers: 0, following: 0 });
  const [exerciseNames, setExerciseNames] = useState(cached?.exerciseNames || []);
  const [editor, setEditor] = useState(false);
  const [meId, setMeId] = useState(cached?.meId ?? null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null); // null = sem busca
  const [searching, setSearching] = useState(false);
  const [pushOpen, setPushOpen] = useState(false);
  const [modal, setModal] = useState(null); // start do ProfileModal
  const [light, setLight] = useState(false);

  useEffect(() => { load(); setLight(document.documentElement.getAttribute('data-theme') === 'light'); }, []);

  function toggleTheme() {
    const next = light ? 'dark' : 'light';
    setLight(!light);
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('ferroficha_theme', next);
  }

  async function signOut() {
    await supabase.auth.signOut();
    clearCache();
    router.push('/login');
    router.refresh();
  }

  async function load() {
    if (!peek('perfil')) setLoading(true);
    try {
      const { data: authSess } = await supabase.auth.getSession(); // local, sem ida ao servidor (o proxy já valida)
      const uid = authSess?.session?.user?.id;
      setMeId(uid);
      const [{ data: p, error: pErr }, { data: sess }] = await Promise.all([
        supabase.from('profiles').select('*').eq('user_id', uid).maybeSingle(),
        supabase.from('sessions').select('exercises'),
      ]);
      if (pErr) throw pErr;
      setProfile(p);
      setExerciseNames([...new Set((sess || []).flatMap((s) => (s.exercises || []).map((e) => e.name).filter(Boolean)))].sort());
      let socialNow = { followers: 0, following: 0 };
      if (p) {
        const { data: soc } = await supabase.rpc('profile_social', { p_user: uid });
        if (soc?.[0]) { socialNow = { followers: Number(soc[0].followers), following: Number(soc[0].following) }; setSocial(socialNow); }
      }
      put('perfil', { profile: p, social: socialNow, meId: uid, exerciseNames: [...new Set((sess || []).flatMap((s) => (s.exercises || []).map((e) => e.name).filter(Boolean)))].sort() });
    } catch (err) {
      toast('Erro ao carregar o perfil: ' + (err.message || 'tente recarregar.'), 'error');
    }
    setLoading(false);
  }

  async function refreshSocial() {
    if (!meId) return;
    const { data: soc } = await supabase.rpc('profile_social', { p_user: meId });
    if (soc?.[0]) setSocial({ followers: Number(soc[0].followers), following: Number(soc[0].following) });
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

  if (loading) return <div><div className="section-title"><h2>Perfil</h2></div><SkeletonProfile /></div>;

  const prs = Array.isArray(profile?.prs) ? profile.prs : [];

  const tint = cardTint(profile?.card_colors);

  return (
    <div className="perfil-page">
      <div className="section-title"><h2>Perfil</h2>
        <MoreMenu items={[
          ...(profile ? [{ label: 'Editar perfil', icon: 'edit', onClick: () => setEditor(true) }] : []),
          { label: 'Avisos', icon: 'bell', onClick: () => setPushOpen(true) },
          { label: 'Dados', icon: 'database', onClick: () => router.push('/data') },
          { label: light ? 'Tema escuro' : 'Tema claro', icon: light ? 'moon' : 'sun', onClick: toggleTheme },
          { label: 'Sair', icon: 'logout', onClick: signOut },
        ]} />
      </div>

      {profile ? (
        <>
          <div className="section-title"><h2>Encontrar pessoas</h2></div>
          <form onSubmit={search} className="row" style={{ marginBottom: 12 }}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome ou @usuário" />
            <button className="btn btn-primary" disabled={searching}>Buscar</button>
          </form>
          {results && (
            <div style={{ marginBottom: 14 }}>
              <div className="section-title"><h2>Resultados</h2><button className="btn btn-sm btn-ghost" onClick={() => { setResults(null); setQuery(''); }}>Limpar</button></div>
              {!results.length ? <div className="empty">Ninguém com esse nome.</div> : (
                <div className="grid" style={{ gap: 8 }}>
                  {results.map((r) => {
                    const t = cardTint(r.card_colors);
                    return (
                      <div key={r.user_id} className={'list-item' + (t ? ' ' + t.className : '')} style={{ cursor: 'pointer', ...(t?.style || {}) }} onClick={() => setModal({ type: 'profile', userId: r.user_id })}>
                        <Avatar url={r.avatar_url} name={r.display_name} size={44} />
                        <div className="main"><h3>{r.display_name}</h3><div className="faint" style={{ fontSize: 12 }}>@{r.username}</div></div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      ) : null}

      {!profile ? (
        <div className="card" style={{ textAlign: 'center', marginBottom: 14 }}>
          <div className="empty" style={{ padding: '10px 0' }}><div className="big"><Icon name="user" size={38} /></div></div>
          <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>Crie seu perfil</h3>
          <p className="faint" style={{ margin: '0 0 14px' }}>Crie seu perfil, siga amigos e mostre seus recordes. Seus treinos seguem privados.</p>
          <button className="btn btn-primary" onClick={() => setEditor(true)}>Criar perfil</button>
        </div>
      ) : (
        <div className={'card' + (tint ? ' ' + tint.className : '')} style={{ marginBottom: 14, ...(tint?.style || {}) }}>
          <div className="profile-head">
            <Avatar url={profile.avatar_url} name={profile.display_name} size={84} />
            <h2>{profile.display_name}</h2>
            <div className="faint">@{profile.username}</div>
            {profile.bio ? <div style={{ fontSize: 14, maxWidth: 360 }}>{profile.bio}</div> : null}
            <div className="follow-counts">
              <button onClick={() => setModal({ type: 'list', userId: meId, kind: 'followers' })}><b>{social.followers}</b> seguidores</button>
              <button onClick={() => setModal({ type: 'list', userId: meId, kind: 'following' })}><b>{social.following}</b> seguindo</button>
            </div>
          </div>

          <div className="mini-stats">
            <div><div className="n">{profile.sessions_count}</div><div className="l">Treinos</div></div>
            <div><div className="n">{fmtVolume(profile.total_volume)}</div><div className="l">Volume</div></div>
            <div><div className="n" style={{ fontSize: 12 }}>{lastTrainedText(profile.last_session_at).replace('Treinou ', '')}</div><div className="l">Treinou</div></div>
          </div>

          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Recordes em destaque</h3>
          {prs.length ? prs.map((p) => (
            <div className="pr-row" key={p.name}><Icon name="trophy" size={16} /><span>{p.name}</span><span className="kg">{fmtKg(p.kg)}</span></div>
          )) : <div className="faint" style={{ fontSize: 13 }}>Recordes aparecem depois dos primeiros treinos com carga.</div>}
        </div>
      )}

      <CoachingSection />


      {modal && (
        <ProfileModal
          supabase={supabase}
          meId={meId}
          hasProfile={!!profile}
          start={modal}
          onClose={() => setModal(null)}
          onChanged={refreshSocial}
        />
      )}

      {editor && (
        <ProfileEditor
          supabase={supabase}
          profile={profile}
          exerciseNames={exerciseNames}
          onClose={() => setEditor(false)}
          onSaved={() => { setEditor(false); load(); }}
        />
      )}
      {pushOpen && <PushModal onClose={() => setPushOpen(false)} />}
    </div>
  );
}
