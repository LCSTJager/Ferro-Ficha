'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { SkeletonProfile } from '@/components/Skeleton';
import Avatar from '@/components/Avatar';
import ProfileEditor from '@/components/ProfileEditor';
import ProfileModal from '@/components/ProfileModal';
import CoachingSection from '@/components/CoachingSection';
import { createClient } from '@/lib/supabase/client';
import { clearCache } from '@/lib/cache';
import { toast } from '@/lib/toast';
import { fmtKg, fmtVolume, lastTrainedText } from '@/lib/profile';

export default function PerfilPage() {
  const supabase = createClient();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [social, setSocial] = useState({ followers: 0, following: 0 });
  const [exerciseNames, setExerciseNames] = useState([]);
  const [editor, setEditor] = useState(false);
  const [meId, setMeId] = useState(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null); // null = sem busca
  const [searching, setSearching] = useState(false);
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
    setLoading(true);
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
      if (p) {
        const { data: soc } = await supabase.rpc('profile_social', { p_user: uid });
        if (soc?.[0]) setSocial({ followers: Number(soc[0].followers), following: Number(soc[0].following) });
      }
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

  return (
    <div className="perfil-page">
      <div className="section-title"><h2>Perfil</h2></div>

      {!profile ? (
        <div className="card" style={{ textAlign: 'center', marginBottom: 14 }}>
          <div className="empty" style={{ padding: '10px 0' }}><div className="big"><Icon name="user" size={38} /></div></div>
          <h3 style={{ margin: '0 0 6px', fontSize: 22 }}>Crie seu perfil</h3>
          <p className="faint" style={{ margin: '0 0 14px' }}>Com perfil você segue outras pessoas, aparece nas buscas e mostra seus recordes. Os seus treinos continuam privados: só nome, foto, bio e recordes ficam visíveis.</p>
          <button className="btn btn-primary" onClick={() => setEditor(true)}>Criar perfil</button>
        </div>
      ) : (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="profile-head">
            <Avatar url={profile.avatar_url} name={profile.display_name} size={84} />
            <h2>{profile.display_name}</h2>
            <div className="faint">@{profile.username}</div>
            {profile.bio ? <div style={{ fontSize: 14, maxWidth: 360 }}>{profile.bio}</div> : null}
            <div className="follow-counts">
              <button onClick={() => setModal({ type: 'list', userId: meId, kind: 'followers' })}><b>{social.followers}</b> seguidores</button>
              <button onClick={() => setModal({ type: 'list', userId: meId, kind: 'following' })}><b>{social.following}</b> seguindo</button>
            </div>
            <button className="btn btn-sm" onClick={() => setEditor(true)}><Icon name="edit" /> Editar perfil</button>
          </div>

          <div className="mini-stats">
            <div><div className="n">{profile.sessions_count}</div><div className="l">Treinos</div></div>
            <div><div className="n">{fmtVolume(profile.total_volume)}</div><div className="l">Volume total</div></div>
            <div><div className="n" style={{ fontSize: 12 }}>{lastTrainedText(profile.last_session_at).replace('Treinou ', '')}</div><div className="l">Último treino</div></div>
          </div>

          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Recordes em destaque</h3>
          {prs.length ? prs.map((p) => (
            <div className="pr-row" key={p.name}><Icon name="trophy" size={16} /><span>{p.name}</span><span className="kg">{fmtKg(p.kg)}</span></div>
          )) : <div className="faint" style={{ fontSize: 13 }}>Registre treinos com carga para os recordes aparecerem aqui.</div>}
        </div>
      )}

      <div className="section-title"><h2>Encontrar pessoas</h2></div>
      {profile ? (
        <>
          <form onSubmit={search} className="row" style={{ marginBottom: 12 }}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome ou @usuário" />
            <button className="btn btn-primary" disabled={searching}><Icon name="search" /> Buscar</button>
          </form>
          {results && (
            <div style={{ marginBottom: 14 }}>
              <div className="section-title"><h2>Resultados</h2><button className="btn btn-sm btn-ghost" onClick={() => { setResults(null); setQuery(''); }}>Limpar</button></div>
              {!results.length ? <div className="empty">Ninguém encontrado com esse nome.</div> : (
                <div className="grid" style={{ gap: 8 }}>
                  {results.map((r) => (
                    <div key={r.user_id} className="list-item" style={{ cursor: 'pointer' }} onClick={() => setModal({ type: 'profile', userId: r.user_id })}>
                      <Avatar url={r.avatar_url} name={r.display_name} size={44} />
                      <div className="main"><h3>{r.display_name}</h3><div className="faint" style={{ fontSize: 12 }}>@{r.username}</div></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      ) : <div className="faint" style={{ fontSize: 13, marginBottom: 14 }}>Crie seu perfil acima para buscar e seguir pessoas.</div>}

      <CoachingSection />

      <div className="section-title"><h2>Mais</h2></div>
      <div className="grid" style={{ gap: 8 }}>
        <div className="list-item" style={{ cursor: 'pointer' }} onClick={() => router.push('/gyms')}><div className="link-row main"><Icon name="building" /><h3 style={{ margin: 0 }}>Minhas academias</h3></div></div>
        <div className="list-item" style={{ cursor: 'pointer' }} onClick={() => router.push('/data')}><div className="link-row main"><Icon name="database" /><h3 style={{ margin: 0 }}>Importar e exportar dados</h3></div></div>
        <div className="list-item" style={{ cursor: 'pointer' }} onClick={toggleTheme}><div className="link-row main"><Icon name={light ? 'moon' : 'sun'} /><h3 style={{ margin: 0 }}>{light ? 'Tema escuro' : 'Tema claro'}</h3></div></div>
        <div className="list-item" style={{ cursor: 'pointer' }} onClick={signOut}><div className="link-row main"><Icon name="logout" /><h3 style={{ margin: 0 }}>Sair</h3></div></div>
      </div>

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
    </div>
  );
}
