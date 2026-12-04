'use client';
import { useEffect, useState } from 'react';
import { peek, put } from '@/lib/cache';
import { SkeletonRows } from '@/components/Skeleton';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import { toast } from '@/lib/toast';
import { fmtDate, fmtDuration, saveActiveSession, plannedSummary, loadActiveSession, clearActiveSession } from '@/lib/utils';
import { fetchExerciseHistory, buildSetsWithPlaceholders, normName } from '@/lib/history';

export default function DashboardPage() {
  const supabase = createClient();
  const router = useRouter();
  const cached = peek('dashboard');
  const [loading, setLoading] = useState(!cached);
  const [workouts, setWorkouts] = useState(cached?.workouts || []);
  const [gyms, setGyms] = useState(cached?.gyms || []);
  const [recent, setRecent] = useState(cached?.recent || []);
  const [monthCount, setMonthCount] = useState(cached?.monthCount || 0);
  const [showStartModal, setShowStartModal] = useState(false);
  // treino em andamento encontrado ao tentar iniciar outro, aguardando decisão
  const [conflict, setConflict] = useState(null); // { session, startFn }

  useEffect(() => {
    load();
  }, []);

  async function load() {
    if (!peek('dashboard')) setLoading(true);
    const firstOfMonth = new Date();
    firstOfMonth.setDate(1);
    firstOfMonth.setHours(0, 0, 0, 0);

    try {
      const [{ data: w, error: wErr }, { data: g, error: gErr }, { data: recentSessions, error: sErr }, { count, error: cErr }] = await Promise.all([
        supabase.from('workouts').select('id,name,category,exercises').order('created_at', { ascending: false }),
        supabase.from('gyms').select('id,name'),
        supabase.from('sessions').select('*').order('start_time', { ascending: false }).limit(4),
        supabase.from('sessions').select('id', { count: 'exact', head: true }).gte('start_time', firstOfMonth.toISOString()),
      ]);
      const firstError = wErr || gErr || sErr || cErr;
      if (firstError) throw firstError;
      setWorkouts(w || []);
      setGyms(g || []);
      setRecent(recentSessions || []);
      setMonthCount(count || 0);
      put('dashboard', { workouts: w || [], gyms: g || [], recent: recentSessions || [], monthCount: count || 0 });
    } catch (err) {
      console.error('Erro ao carregar dashboard:', err);
      toast('Erro ao carregar seus dados: ' + (err.message || 'tente recarregar a página.'), 'error');
    }
    setLoading(false);
  }

  // Se já existe treino em andamento, pergunta antes de sobrescrever.
  function guardedStart(startFn) {
    const existing = loadActiveSession();
    if (existing) {
      setShowStartModal(false);
      setConflict({ session: existing, startFn });
      return;
    }
    startFn();
  }

  async function startSession(workout) {
    try {
      setShowStartModal(false);
      const exercises = workout.exercises || [];

      // Peso/reps de cada exercício vêm da última vez que ele foi realizado,
      // em qualquer ficha ou treino livre (placeholder, não valor preenchido).
      let history = new Map();
      try {
        history = await fetchExerciseHistory(supabase);
      } catch (histErr) {
        console.error('Erro ao buscar histórico de exercícios:', histErr);
        toast('Não consegui buscar as cargas anteriores; usando as da ficha.', 'error');
      }

      const session = {
        workoutId: workout.id,
        workoutName: workout.name,
        startTime: new Date().toISOString(),
        exercises: exercises.map((e) => {
          const plannedSets = e.plannedSets || [];
          const lastSets = history.get(normName(e.name))?.sets;
          if (e.kind === 'cardio') {
            const ps = plannedSets[0] || {};
            return {
              exerciseId: e.id, name: e.name, muscleGroup: e.muscleGroup, kind: 'cardio',
              plannedSummary: plannedSummary(plannedSets), completed: false,
              sets: [{ setNumber: 1, weight: '', reps: '', minutes: ps.minutes ?? '', intensity: ps.intensity ?? 2, notes: '', done: false }],
            };
          }
          return {
            exerciseId: e.id,
            name: e.name,
            muscleGroup: e.muscleGroup,
            groupId: e.groupId,
            plannedSummary: plannedSummary(plannedSets),
            completed: false,
            sets: buildSetsWithPlaceholders(plannedSets, lastSets),
          };
        }),
      };
      const ok = saveActiveSession(session);
      if (!ok) {
        toast('Armazenamento local bloqueado. Saia do modo privado para iniciar o treino.', 'error');
        return;
      }
      router.push('/session');
    } catch (err) {
      console.error('Erro ao iniciar treino:', err);
      toast('Não consegui iniciar esse treino: ' + (err.message || 'erro desconhecido.'), 'error');
    }
  }

  function startEmptySession() {
    setShowStartModal(false);
    const ok = saveActiveSession({
      workoutId: null,
      workoutName: 'Treino livre',
      startTime: new Date().toISOString(),
      exercises: [],
    });
    if (!ok) {
      toast('Armazenamento local bloqueado. Saia do modo privado para iniciar o treino.', 'error');
      return;
    }
    router.push('/session');
  }

  const last = recent[0];

  return (
    <div>
      <div className="hero-start" style={{ marginBottom: 18 }}>
        <div className="plate"><Icon name="dumbbell" size={30} /></div>
        <div className="info">
          <h2>Bora treinar?</h2>
          <p>{workouts.length ? 'Escolha uma ficha e comece agora.' : 'Cadastre seu primeiro treino, ou comece um treino livre.'}</p>
        </div>
        <button className="btn btn-primary go" onClick={() => setShowStartModal(true)}>
          Iniciar treino
        </button>
      </div>

      <div className="grid grid-3" style={{ marginBottom: 18 }}>
        <div className="stat-card"><div className="num">{monthCount}</div><div className="lbl">Treinos este mês</div></div>
        <div className="stat-card"><div className="num">{workouts.length}</div><div className="lbl">Fichas cadastradas</div></div>
        <div className="stat-card"><div className="num">{last ? fmtDate(last.start_time) : '—'}</div><div className="lbl">Último treino</div></div>
      </div>

      <div className="grid grid-3" style={{ marginBottom: 18 }}>
        <button className="btn btn-block" onClick={() => router.push('/workouts')}>Gerenciar treinos</button>
        <button className="btn btn-block" onClick={() => router.push('/history')}>Ver histórico</button>
        <button className="btn btn-block" onClick={() => router.push('/gyms')}>Academias</button>
      </div>

      <div className="section-title"><h2>Últimos treinos</h2></div>
      {loading ? (
        <SkeletonRows rows={3} />
      ) : !recent.length ? (
        <div className="empty"><div className="big"><Icon name="clipboard" size={38} /></div>Nenhum treino registrado ainda.</div>
      ) : (
        recent.map((s) => {
          const gym = gyms.find((g) => g.id === s.gym_id);
          return (
            <div key={s.id} className="list-item" style={{ marginBottom: 8, cursor: 'pointer' }} onClick={() => router.push('/history')}>
              <div className="main">
                <h3>{s.workout_name}</h3>
                <div className="faint">{fmtDate(s.start_time)} · {fmtDuration(s.duration_sec)} {gym ? '· ' + gym.name : ''}</div>
              </div>
              {s.overall_rating ? <span className="tag"><Icon name="star" size={11} fill /> {s.overall_rating}</span> : null}
            </div>
          );
        })
      )}

      {showStartModal && (
        <Modal onClose={() => setShowStartModal(false)}>
          <div className="modal-head"><h2>Escolher treino</h2><button className="icon-btn" onClick={() => setShowStartModal(false)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="grid" style={{ gap: 10, marginBottom: 14 }}>
            {workouts.length ? (
              workouts.map((w) => (
                <div key={w.id} className="list-item" style={{ cursor: 'pointer' }} onClick={() => guardedStart(() => startSession(w))}>
                  <div className="main"><h3>{w.name}</h3><div className="faint">{w.category} · {(w.exercises || []).length} exercícios</div></div>
                  <Icon name="play" size={16} fill />
                </div>
              ))
            ) : (
              <div className="faint">Nenhuma ficha cadastrada ainda.</div>
            )}
          </div>
          <button className="btn btn-block" onClick={() => guardedStart(startEmptySession)}>Iniciar treino vazio (sem ficha)</button>
        </Modal>
      )}

      {conflict && (
        <Modal onClose={() => setConflict(null)}>
          <div className="modal-head"><h2>Treino em andamento</h2><button className="icon-btn" onClick={() => setConflict(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <p>
            Você já tem um treino rolando: <strong>{conflict.session.workoutName}</strong>, iniciado em {fmtDate(conflict.session.startTime)} com{' '}
            {(conflict.session.exercises || []).length} exercício(s). Iniciar outro apaga o progresso dele.
          </p>
          <div className="grid" style={{ gap: 8 }}>
            <button className="btn btn-primary" onClick={() => { setConflict(null); router.push('/session'); }}>
              Continuar o treino em andamento
            </button>
            <button
              className="btn btn-danger"
              onClick={() => {
                const { startFn } = conflict;
                clearActiveSession();
                setConflict(null);
                startFn();
              }}
            >
              Descartar e iniciar o novo
            </button>
            <button className="btn btn-ghost" onClick={() => setConflict(null)}>Cancelar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
