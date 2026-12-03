'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Icon from '@/components/Icon';
import Biset from '@/components/Biset';
import { groupBlocks } from '@/lib/biset';
import { SkeletonRows } from '@/components/Skeleton';
import Avatar from '@/components/Avatar';
import Modal from '@/components/Modal';
import SessionComments from '@/components/SessionComments';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';
import { fmtDateTime, fmtDuration, calcSessionVolume, plannedSummary, uid } from '@/lib/utils';

// ---------------------------------------------------------------- lista de alunos
function StudentsHome({ supabase, meId }) {
  const router = useRouter();
  const [rows, setRows] = useState([]); // vínculos em que eu sou o professor, com perfil do aluno
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase.from('coaching').select('*').eq('teacher_id', meId).order('created_at', { ascending: false });
    if (error) { toast('Erro ao carregar alunos: ' + error.message, 'error'); setLoading(false); return; }
    const ids = (data || []).map((r) => r.student_id);
    let profiles = {};
    if (ids.length) {
      const { data: ps } = await supabase.from('profiles').select('user_id,display_name,username,avatar_url').in('user_id', ids);
      profiles = Object.fromEntries((ps || []).map((p) => [p.user_id, p]));
    }
    setRows((data || []).map((r) => ({ ...r, student: profiles[r.student_id] })));
    setLoading(false);
  }

  async function search(e) {
    e.preventDefault();
    if (query.trim().length < 2) { toast('Digite pelo menos 2 letras.', 'error'); return; }
    const { data, error } = await supabase.rpc('search_profiles', { p_query: query.trim() });
    if (error) { toast('Erro na busca: ' + error.message, 'error'); return; }
    setResults(data || []);
  }

  async function invite(p) {
    setBusy(true);
    const { error } = await supabase.from('coaching').insert({ teacher_id: meId, student_id: p.user_id });
    setBusy(false);
    if (error) { toast(error.code === '23505' ? 'Essa pessoa já foi convidada.' : 'Erro ao convidar: ' + error.message, 'error'); return; }
    toast('Convite enviado. O aluno precisa aceitar em Perfil.', 'success');
    setResults(null); setQuery('');
    load();
  }

  async function cancel(r) {
    const ok = await confirmDialog(r.status === 'pending'
      ? { title: 'Cancelar convite?', message: `O convite para ${r.student?.display_name || 'essa pessoa'} será removido.`, confirmLabel: 'Cancelar convite' }
      : { title: 'Encerrar vínculo?', message: `Você deixa de ver os treinos de ${r.student?.display_name || 'esse aluno'}.`, confirmLabel: 'Encerrar' });
    if (!ok) return;
    const { error } = await supabase.from('coaching').delete().eq('id', r.id);
    if (error) { toast('Erro: ' + error.message, 'error'); return; }
    load();
  }

  const active = rows.filter((r) => r.status === 'active');
  const pending = rows.filter((r) => r.status === 'pending');
  const already = new Set(rows.map((r) => r.student_id));

  return (
    <div>
      <div className="section-title"><h2>Painel do professor</h2></div>

      <div className="card" style={{ marginBottom: 14 }}>
        <h3 style={{ margin: '0 0 8px', fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Convidar aluno</h3>
        <form onSubmit={search} className="row">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome ou @usuário do aluno" />
          <button className="btn btn-primary"><Icon name="search" /> Buscar</button>
        </form>
        <div className="faint" style={{ fontSize: 12, marginTop: 6 }}>O aluno precisa ter perfil e aceitar o convite antes de você ver qualquer coisa.</div>
        {results && (
          <div className="grid" style={{ gap: 6, marginTop: 10 }}>
            {!results.length ? <div className="faint">Ninguém encontrado.</div> : results.map((p) => (
              <div className="list-item" key={p.user_id}>
                <Avatar url={p.avatar_url} name={p.display_name} size={38} />
                <div className="main"><h3>{p.display_name}</h3><div className="faint" style={{ fontSize: 12 }}>@{p.username}</div></div>
                {already.has(p.user_id) ? <span className="tag">já vinculado</span> : <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => invite(p)}>Convidar</button>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="section-title"><h2>Alunos</h2></div>
      {loading ? <SkeletonRows rows={3} avatar /> : !active.length ? (
        <div className="empty"><div className="big"><Icon name="users" size={38} /></div>Nenhum aluno ainda. Convide alguém acima.</div>
      ) : (
        <div className="grid" style={{ gap: 8, marginBottom: 14 }}>
          {active.map((r) => (
            <div className="list-item" key={r.id} style={{ cursor: 'pointer' }} onClick={() => router.push('/professor?aluno=' + r.student_id)}>
              <Avatar url={r.student?.avatar_url} name={r.student?.display_name || '?'} size={44} />
              <div className="main"><h3>{r.student?.display_name || 'Aluno'}</h3><div className="faint" style={{ fontSize: 12 }}>@{r.student?.username}</div></div>
              <Icon name="chart" size={16} />
            </div>
          ))}
        </div>
      )}

      {pending.length > 0 && (
        <>
          <div className="section-title"><h2>Convites pendentes</h2></div>
          <div className="grid" style={{ gap: 8 }}>
            {pending.map((r) => (
              <div className="list-item" key={r.id}>
                <Avatar url={r.student?.avatar_url} name={r.student?.display_name || '?'} size={38} />
                <div className="main"><h3>{r.student?.display_name || 'Aluno'}</h3><div className="faint" style={{ fontSize: 12 }}>Aguardando aceite</div></div>
                <button className="btn btn-sm btn-ghost" onClick={() => cancel(r)}>Cancelar</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- um aluno
function StudentView({ supabase, studentId }) {
  const router = useRouter();
  const [student, setStudent] = useState(null);
  const [tab, setTab] = useState('sessions');
  const [sessions, setSessions] = useState([]);
  const [workouts, setWorkouts] = useState([]);
  const [myWorkouts, setMyWorkouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [sendOpen, setSendOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { load(); }, [studentId]);

  async function load() {
    setLoading(true);
    const [{ data: p }, s, w, mine] = await Promise.all([
      supabase.from('profiles').select('user_id,display_name,username,avatar_url').eq('user_id', studentId).maybeSingle(),
      supabase.rpc('coach_student_sessions', { p_student: studentId }),
      supabase.rpc('coach_student_workouts', { p_student: studentId }),
      supabase.from('workouts').select('*').order('created_at', { ascending: false }),
    ]);
    setStudent(p);
    if (s.error || w.error) toast('Erro ao carregar dados do aluno: ' + (s.error || w.error).message, 'error');
    setSessions(s.data || []);
    setWorkouts(w.data || []);
    setMyWorkouts(mine.data || []);
    setLoading(false);
  }

  async function sendWorkout(w) {
    setBusy(true);
    const { error } = await supabase.rpc('coach_send_workout', {
      p_student: studentId,
      p_name: w.name,
      p_category: w.category,
      p_description: w.description || '',
      p_exercises: (w.exercises || []).map((e) => ({ ...e, id: uid() })),
    });
    setBusy(false);
    if (error) { toast('Erro ao enviar a ficha: ' + error.message, 'error'); return; }
    toast('Ficha enviada ao aluno.', 'success');
    setSendOpen(false);
    load();
  }

  async function deleteWorkout(w) {
    const ok = await confirmDialog({
      title: 'Excluir ficha do aluno?',
      message: `"${w.name}" será removida da conta de ${student?.display_name || 'seu aluno'}. As sessões já feitas com ela continuam no histórico.`,
      confirmLabel: 'Excluir',
    });
    if (!ok) return;
    const { data, error } = await supabase.rpc('coach_delete_workout', { p_workout: w.id });
    if (error || !data) { toast('Não consegui excluir: ' + (error?.message || 'sem permissão.'), 'error'); return; }
    toast('Ficha excluída.');
    load();
  }

  if (loading) return <SkeletonRows rows={3} avatar />;

  return (
    <div>
      <button className="btn btn-sm btn-ghost" onClick={() => router.push('/professor')} style={{ marginBottom: 8 }}>← Alunos</button>
      <div className="row" style={{ marginBottom: 14 }}>
        <Avatar url={student?.avatar_url} name={student?.display_name || '?'} size={52} />
        <div><h2 style={{ margin: 0, fontSize: 26 }}>{student?.display_name || 'Aluno'}</h2><div className="faint">@{student?.username}</div></div>
      </div>

      <div className="tabs-inline">
        <button className={'btn' + (tab === 'sessions' ? ' btn-primary' : '')} onClick={() => setTab('sessions')}>Sessões ({sessions.length})</button>
        <button className={'btn' + (tab === 'workouts' ? ' btn-primary' : '')} onClick={() => setTab('workouts')}>Fichas ({workouts.length})</button>
      </div>

      {tab === 'sessions' ? (
        !sessions.length ? <div className="empty"><div className="big"><Icon name="clock" size={38} /></div>Esse aluno ainda não registrou sessões.</div> : (
          <div className="grid" style={{ gap: 8 }}>
            {sessions.map((s) => (
              <div className="list-item" key={s.id} style={{ cursor: 'pointer' }} onClick={() => setDetail(s)}>
                <div className="main"><h3>{s.workout_name}</h3><div className="faint">{fmtDateTime(s.start_time)} · {fmtDuration(s.duration_sec)} · {(s.total_volume ?? calcSessionVolume(s.exercises)).toLocaleString('pt-BR')} kg</div></div>
                {s.overall_rating ? <span className="tag"><Icon name="star" size={11} fill /> {s.overall_rating}</span> : null}
              </div>
            ))}
          </div>
        )
      ) : (
        <div>
          <button className="btn btn-primary btn-block" style={{ marginBottom: 12 }} onClick={() => setSendOpen(true)}>Enviar uma das minhas fichas</button>
          {!workouts.length ? <div className="empty"><div className="big"><Icon name="clipboard" size={38} /></div>O aluno não tem fichas.</div> : (
            <div className="grid" style={{ gap: 8 }}>
              {workouts.map((w) => (
                <div className="list-item" key={w.id}>
                  <div className="main">
                    <h3>{w.name}</h3>
                    <div className="faint">{w.category} · {(w.exercises || []).length} exercícios</div>
                  </div>
                  {w.coach_id ? <span className="tag">do professor</span> : null}
                  <button className="btn btn-sm btn-danger" title="Excluir ficha" onClick={() => deleteWorkout(w)}><Icon name="trash" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {detail && (
        <Modal onClose={() => setDetail(null)}>
          <div className="modal-head"><h2>{detail.workout_name}</h2><button className="icon-btn" onClick={() => setDetail(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="faint" style={{ marginBottom: 10 }}>
            {fmtDateTime(detail.start_time)} · duração {fmtDuration(detail.duration_sec)}<br />
            {detail.overall_rating ? 'Nota: ' + detail.overall_rating + '/10 · ' : ''}{detail.energy_level ? 'Energia: ' + detail.energy_level + '/10' : ''}<br />
            Volume total: <strong>{(detail.total_volume ?? calcSessionVolume(detail.exercises)).toLocaleString('pt-BR')} kg</strong>
          </div>
          {detail.feeling ? <div className="faint" style={{ marginBottom: 8 }}>{detail.feeling}</div> : null}
          {detail.notes ? <div className="faint" style={{ marginBottom: 12 }}>{detail.notes}</div> : null}
          {groupBlocks(detail.exercises).map((blk) => {
            const rows = blk.idxs.map((i) => { const ex = detail.exercises[i]; return (
            <div className="ex-row" key={i}>
              <strong>{ex.name}</strong> <span className="faint">({ex.muscleGroup})</span>
              <div className="meta">{((ex.sets || []).filter((set) => (set.weight !== '' && set.weight != null) || (set.reps !== '' && set.reps != null)).map((set) => `${set.reps || '—'}x${set.weight || '—'}kg`).join(' · ') || 'sem séries registradas')}</div>
            </div>
            ); });
            return blk.idxs.length > 1 ? <Biset key={blk.key}>{rows}</Biset> : rows;
          })}
          <SessionComments sessionId={detail.id} isOwner={false} />
        </Modal>
      )}

      {sendOpen && (
        <Modal onClose={() => setSendOpen(false)}>
          <div className="modal-head"><h2>Enviar ficha</h2><button className="icon-btn" onClick={() => setSendOpen(false)} aria-label="Fechar"><Icon name="x" /></button></div>
          <p className="faint">Escolha uma das suas fichas. Ela vira uma cópia na conta do aluno. Para criar uma nova, use a aba Treinos.</p>
          {!myWorkouts.length ? <div className="empty">Você ainda não tem fichas.</div> : (
            <div className="grid" style={{ gap: 8 }}>
              {myWorkouts.map((w) => (
                <div className="list-item" key={w.id} style={{ cursor: busy ? 'default' : 'pointer' }} onClick={() => !busy && sendWorkout(w)}>
                  <div className="main"><h3>{w.name}</h3><div className="faint">{w.category} · {(w.exercises || []).length} exercícios</div></div>
                  <Icon name="share" size={16} />
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- página
function ProfessorInner() {
  const supabase = createClient();
  const aluno = useSearchParams().get('aluno');
  const [state, setState] = useState({ loading: true, meId: null, teacher: false });

  useEffect(() => {
    (async () => {
      const { data: sess } = await supabase.auth.getSession(); // local, sem ida ao servidor (o middleware já valida)
      const meId = sess?.session?.user?.id;
      const { data } = await supabase.from('teacher_profiles').select('user_id').eq('user_id', meId).maybeSingle();
      setState({ loading: false, meId, teacher: !!data });
    })();
  }, []);

  if (state.loading) return <SkeletonRows rows={3} avatar />;
  if (!state.teacher) {
    return <div className="empty"><div className="big"><Icon name="users" size={38} /></div>Esta área é só para professores.</div>;
  }
  return aluno ? <StudentView supabase={supabase} studentId={aluno} /> : <StudentsHome supabase={supabase} meId={state.meId} />;
}

export default function ProfessorPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={3} avatar />}>
      <ProfessorInner />
    </Suspense>
  );
}
