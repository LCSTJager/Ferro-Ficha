'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import ProfileEditor from '@/components/ProfileEditor';
import CoachingSection from '@/components/CoachingSection';
import { createClient } from '@/lib/supabase/client';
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

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth?.user?.id;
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

  if (loading) return <div className="empty">Carregando...</div>;

  const prs = Array.isArray(profile?.prs) ? profile.prs : [];

  return (
    <div>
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
            <div className="faint" style={{ fontSize: 12 }}>{social.followers} seguidores · {social.following} seguindo</div>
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

      <CoachingSection />

      <div className="section-title"><h2>Mais</h2></div>
      <div className="grid" style={{ gap: 8 }}>
        <div className="list-item" style={{ cursor: 'pointer' }} onClick={() => router.push('/gyms')}><div className="link-row main"><Icon name="building" /><h3 style={{ margin: 0 }}>Minhas academias</h3></div></div>
        <div className="list-item" style={{ cursor: 'pointer' }} onClick={() => router.push('/data')}><div className="link-row main"><Icon name="database" /><h3 style={{ margin: 0 }}>Importar e exportar dados</h3></div></div>
      </div>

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
