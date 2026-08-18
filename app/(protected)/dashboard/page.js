'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import { toast } from '@/lib/toast';
import { fmtDate, fmtDuration, saveActiveSession, plannedSummary } from '@/lib/utils';

export default function DashboardPage() {
  const supabase = createClient();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [workouts, setWorkouts] = useState([]);
  const [gyms, setGyms] = useState([]);
  const [recent, setRecent] = useState([]);
  const [monthCount, setMonthCount] = useState(0);
  const [showStartModal, setShowStartModal] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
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
    } catch (err) {
      console.error('Erro ao carregar dashboard:', err);
      toast('Erro ao carregar seus dados: ' + (err.message || 'tente recarregar a página.'), 'error');
    }
    setLoading(false);
  }

  function startSession(workout) {
    try {
      setShowStartModal(false);
      const exercises = workout.exercises || [];
      const session = {
        workoutId: workout.id,
        workoutName: workout.name,
        startTime: new Date().toISOString(),
        exercises: exercises.map((e) => {
          const plannedSets = e.plannedSets || [];
          return {
            exerciseId: e.id,
            name: e.name,
            muscleGroup: e.muscleGroup,
            plannedSummary: plannedSummary(plannedSets),
            completed: false,
            sets: plannedSets.length
              ? plannedSets.map((ps, i) => ({
                  setNumber: i + 1,
                  weight: ps.weight === '' || ps.weight == null ? '' : ps.weight,
                  reps: ps.reps,
                  notes: '',
                }))
              : [{ setNumber: 1, weight: '', reps: 10, notes: '' }],
          };
        }),
      };
      const ok = saveActiveSession(session);
      if (!ok) {
        toast('Não consegui salvar o treino no seu navegador (armazenamento local bloqueado). Tente sair do modo privado/anônimo ou desativar bloqueadores de rastreamento.', 'error');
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
      toast('Não consegui salvar o treino no seu navegador (armazenamento local bloqueado). Tente sair do modo privado/anônimo ou desativar bloqueadores de rastreamento.', 'error');
      return;
    }
    router.push('/session');
  }

  const last = recent[0];

  return (
    <div>
      <div className="hero-start" style={{ marginBottom: 18 }}>
        <div className="plate">🏋️</div>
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
        <button className="btn btn-block" onClick={() => router.push('/workouts')}>📋 Gerenciar treinos</button>
        <button className="btn btn-block" onClick={() => router.push('/history')}>🕓 Ver histórico</button>
        <button className="btn btn-block" onClick={() => router.push('/gyms')}>🏢 Academias</button>
      </div>

      <div className="section-title"><h2>Últimos treinos</h2></div>
      {loading ? (
        <div className="empty">Carregando...</div>
      ) : !recent.length ? (
        <div className="empty"><div className="big">🗒️</div>Nenhum treino registrado ainda.</div>
      ) : (
        recent.map((s) => {
          const gym = gyms.find((g) => g.id === s.gym_id);
          return (
            <div key={s.id} className="list-item" style={{ marginBottom: 8, cursor: 'pointer' }} onClick={() => router.push('/history')}>
              <div className="main">
                <h3>{s.workout_name}</h3>
                <div className="faint">{fmtDate(s.start_time)} · {fmtDuration(s.duration_sec)} {gym ? '· ' + gym.name : ''}</div>
              </div>
              {s.overall_rating ? <span className="tag">★ {s.overall_rating}</span> : null}
            </div>
          );
        })
      )}

      {showStartModal && (
        <Modal onClose={() => setShowStartModal(false)}>
          <div className="modal-head"><h2>Escolher treino</h2><button className="icon-btn" onClick={() => setShowStartModal(false)}>✕</button></div>
          <div className="grid" style={{ gap: 10, marginBottom: 14 }}>
            {workouts.length ? (
              workouts.map((w) => (
                <div key={w.id} className="list-item" style={{ cursor: 'pointer' }} onClick={() => startSession(w)}>
                  <div className="main"><h3>{w.name}</h3><div className="faint">{w.category} · {(w.exercises || []).length} exercícios</div></div>
                  <span>▶️</span>
                </div>
              ))
            ) : (
              <div className="faint">Nenhuma ficha cadastrada ainda.</div>
            )}
          </div>
          <button className="btn btn-block" onClick={startEmptySession}>🆓 Iniciar treino vazio (sem ficha)</button>
        </Modal>
      )}
    </div>
  );
}
