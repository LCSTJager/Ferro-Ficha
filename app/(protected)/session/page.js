'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';
import { refreshMyStats } from '@/lib/profile';
import { findNewRecords } from '@/lib/achievements';
import CelebrationCard from '@/components/CelebrationCard';
import {
  fmtDuration, loadActiveSession, saveActiveSession, clearActiveSession,
  calcSessionVolume, plannedSummary, uid, MUSCLE_GROUPS,
} from '@/lib/utils';
import { fetchExerciseHistory, buildSetsWithPlaceholders, normName } from '@/lib/history';

export default function SessionPage() {
  const supabase = createClient();
  const router = useRouter();
  const [session, setSession] = useState(undefined); // undefined = ainda não carregou, null = não há sessão
  const [elapsed, setElapsed] = useState(0);
  const [gyms, setGyms] = useState([]);
  const [library, setLibrary] = useState([]); // exercícios das fichas + os já feitos em sessões anteriores (inclui avulsos)
  const [history, setHistory] = useState(new Map()); // última ocorrência de cada exercício, por nome
  const [addModal, setAddModal] = useState(false);
  const [adhoc, setAdhoc] = useState({ name: '', muscleGroup: MUSCLE_GROUPS[0], sets: 3, reps: 10 });
  const [finishModal, setFinishModal] = useState(false);
  const [finishForm, setFinishForm] = useState({ rating: 8, energy: 7, feeling: '', gymId: '', notes: '', saveAsWorkout: false, workoutName: '' });
  const [saving, setSaving] = useState(false);
  const [celebration, setCelebration] = useState(null); // dados do card de conquista após finalizar
  const tickRef = useRef(null);
  const createdWorkoutRef = useRef(null); // ficha criada ao finalizar, caso o salvamento da sessão precise ser repetido

  useEffect(() => {
    const s = loadActiveSession();
    setSession(s);
    loadSupport();
  }, []);

  useEffect(() => {
    if (!session) return;
    const tick = () => setElapsed((Date.now() - new Date(session.startTime).getTime()) / 1000);
    tick();
    tickRef.current = setInterval(tick, 1000);
    return () => clearInterval(tickRef.current);
  }, [session?.startTime]);

  async function loadSupport() {
    const [{ data: g }, { data: w }] = await Promise.all([
      supabase.from('gyms').select('id,name').order('name'),
      supabase.from('workouts').select('exercises'),
    ]);
    setGyms(g || []);

    let hist = new Map();
    try {
      hist = await fetchExerciseHistory(supabase);
    } catch (err) {
      console.error('Erro ao buscar histórico de exercícios:', err);
      toast('Não consegui buscar os exercícios e cargas anteriores.', 'error');
    }
    setHistory(hist);

    // Biblioteca: exercícios das fichas primeiro; depois os que só existem no
    // histórico (ex.: avulsos adicionados em treinos anteriores).
    const map = new Map();
    (w || []).forEach((wk) => (wk.exercises || []).forEach((e) => {
      const key = normName(e.name);
      if (key && !map.has(key)) map.set(key, { key, id: e.id, name: e.name, muscleGroup: e.muscleGroup, plannedSets: e.plannedSets || [] });
    }));
    hist.forEach((h, key) => {
      if (!map.has(key)) {
        map.set(key, {
          key, id: uid(), name: h.name, muscleGroup: h.muscleGroup,
          plannedSets: h.sets.map((s) => ({ reps: s.reps, weight: s.weight })),
          fromHistory: true,
        });
      }
    });
    setLibrary([...map.values()].sort((a, b) => a.name.localeCompare(b.name)));
  }

  function persist(next) {
    setSession(next);
    saveActiveSession(next);
  }

  function updateSet(ei, si, field, value) {
    const next = structuredClone(session);
    next.exercises[ei].sets[si][field] = field === 'notes' ? value : (value === '' ? '' : parseFloat(value));
    persist(next);
  }
  function addSet(ei) {
    const next = structuredClone(session);
    const sets = next.exercises[ei].sets;
    const last = sets[sets.length - 1];
    sets.push({
      setNumber: sets.length + 1,
      weight: '', reps: '',
      weightPlaceholder: last ? (last.weight !== '' ? last.weight : last.weightPlaceholder) : '',
      repsPlaceholder: last ? (last.reps !== '' ? last.reps : last.repsPlaceholder) : '',
      notes: '',
    });
    persist(next);
  }
  function removeSet(ei) {
    const next = structuredClone(session);
    next.exercises[ei].sets.pop();
    persist(next);
  }
  // Preenche um campo (ou a série inteira) com o valor mostrado como dica —
  // evita redigitar quando o peso/reps foi igual ao da última vez.
  function fillSetFromPlaceholder(ei, si) {
    const next = structuredClone(session);
    const set = next.exercises[ei].sets[si];
    if (set.weightPlaceholder !== '' && set.weightPlaceholder != null) set.weight = set.weightPlaceholder;
    if (set.repsPlaceholder !== '' && set.repsPlaceholder != null) set.reps = set.repsPlaceholder;
    persist(next);
  }
  function fillAllSetsFromPlaceholder(ei) {
    const next = structuredClone(session);
    next.exercises[ei].sets.forEach((set) => {
      if (set.weightPlaceholder !== '' && set.weightPlaceholder != null) set.weight = set.weightPlaceholder;
      if (set.repsPlaceholder !== '' && set.repsPlaceholder != null) set.reps = set.repsPlaceholder;
    });
    persist(next);
  }
  function toggleDone(ei, val) {
    const next = structuredClone(session);
    next.exercises[ei].completed = val;
    persist(next);
  }
  async function removeExerciseFromSession(ei) {
    if (!(await confirmDialog({ title: 'Remover exercício?', message: `"${session.exercises[ei].name}" sai desta sessão e as séries já registradas dele se perdem.`, confirmLabel: 'Remover' }))) return;
    const next = structuredClone(session);
    next.exercises.splice(ei, 1);
    persist(next);
  }
  function addLibraryExercise(e) {
    const plannedSets = e.plannedSets || [];
    const next = structuredClone(session);
    next.exercises.push({
      exerciseId: e.id, name: e.name, muscleGroup: e.muscleGroup,
      plannedSummary: e.fromHistory ? '' : plannedSummary(plannedSets),
      completed: false,
      sets: buildSetsWithPlaceholders(plannedSets, history.get(normName(e.name))?.sets),
    });
    persist(next);
    setAddModal(false);
    toast('Exercício adicionado à sessão.', 'success');
  }
  function addAdhocExercise() {
    if (!adhoc.name.trim()) { toast('Dê um nome ao exercício.', 'error'); return; }
    const sets = parseInt(adhoc.sets) || 1;
    const reps = parseInt(adhoc.reps) || 1;
    const next = structuredClone(session);
    const planned = Array.from({ length: sets }, () => ({ reps, weight: '' }));
    next.exercises.push({
      exerciseId: uid(), name: adhoc.name.trim(), muscleGroup: adhoc.muscleGroup,
      plannedSummary: plannedSummary(planned),
      completed: false,
      // se o nome já foi usado antes, as cargas da última vez entram como placeholder
      sets: buildSetsWithPlaceholders(planned, history.get(normName(adhoc.name))?.sets),
    });
    persist(next);
    setAddModal(false);
    setAdhoc({ name: '', muscleGroup: MUSCLE_GROUPS[0], sets: 3, reps: 10 });
    toast('Exercício avulso adicionado.', 'success');
  }

  async function finalize() {
    const wantsNewWorkout = !session.workoutId && finishForm.saveAsWorkout;
    const newWorkoutName = finishForm.workoutName.trim();
    if (wantsNewWorkout && !newWorkoutName) { toast('Dê um nome para a nova ficha.', 'error'); return; }

    setSaving(true);

    // Placeholders são só visuais: não vão para o histórico.
    const exercises = session.exercises.map((ex) => ({
      ...ex,
      sets: ex.sets.map(({ weightPlaceholder, repsPlaceholder, ...set }) => set),
    }));

    let workoutId = session.workoutId;
    let workoutName = session.workoutName;

    // Treino livre salvo como ficha: séries, reps e cargas feitas viram o planejado.
    if (wantsNewWorkout) {
      if (!createdWorkoutRef.current) {
        const newWorkout = {
          name: newWorkoutName,
          category: 'Personalizada',
          description: '',
          exercises: session.exercises.map((ex) => ({
            id: uid(),
            name: ex.name,
            muscleGroup: ex.muscleGroup,
            notes: '',
            plannedSets: ex.sets.map((s) => ({
              reps: s.reps !== '' && s.reps != null ? s.reps : (s.repsPlaceholder !== '' && s.repsPlaceholder != null ? s.repsPlaceholder : 10),
              weight: s.weight !== '' && s.weight != null ? s.weight : '',
            })),
          })),
        };
        const { data: created, error: wErr } = await supabase.from('workouts').insert(newWorkout).select('id').single();
        if (wErr || !created) {
          setSaving(false);
          toast('Erro ao criar a ficha: ' + (wErr?.message || 'tente de novo.') + ' O treino continua em andamento.', 'error');
          return;
        }
        createdWorkoutRef.current = { id: created.id, name: newWorkoutName };
      }
      // se a sessão falhar logo abaixo e o usuário tentar de novo, reaproveita a ficha já criada
      workoutId = createdWorkoutRef.current.id;
      workoutName = createdWorkoutRef.current.name;
    }

    const endTime = new Date().toISOString();
    const payload = {
      workout_id: workoutId,
      workout_name: workoutName,
      gym_id: finishForm.gymId || null,
      start_time: session.startTime,
      end_time: endTime,
      duration_sec: Math.round((new Date(endTime) - new Date(session.startTime)) / 1000),
      overall_rating: parseInt(finishForm.rating) || null,
      energy_level: parseInt(finishForm.energy) || null,
      feeling: finishForm.feeling.trim(),
      notes: finishForm.notes.trim(),
      exercises,
      total_volume: calcSessionVolume(exercises),
    };
    // recordes são medidos contra as sessões anteriores, então vêm antes de gravar esta
    const records = await findNewRecords(supabase, exercises);
    const { error } = await supabase.from('sessions').insert(payload);
    setSaving(false);
    if (error) { toast('Erro ao salvar sessão: ' + error.message + ' O treino continua em andamento.', 'error'); return; }
    createdWorkoutRef.current = null;
    clearActiveSession();
    refreshMyStats(supabase); // atualiza recordes do perfil (se a pessoa tiver um)
    setFinishModal(false);
    toast('Treino registrado!', 'success');
    const volume = calcSessionVolume(exercises);
    if (volume > 0) {
      const hasValue = (x) => (x.weight !== '' && x.weight != null) || (x.reps !== '' && x.reps != null);
      setCelebration({
        volume,
        records,
        durationSec: payload.duration_sec,
        sets: exercises.reduce((t, ex) => t + ex.sets.filter(hasValue).length, 0),
        exercises: exercises.filter((ex) => ex.sets.some(hasValue)).length,
      });
    } else {
      router.push('/dashboard');
    }
  }

  if (session === undefined) return <div className="empty">Carregando...</div>;

  if (!session) {
    return (
      <div className="empty">
        <div className="big"><Icon name="dumbbell" size={38} /></div>Nenhum treino em andamento.
        <div style={{ marginTop: 14 }}><button className="btn btn-primary" onClick={() => router.push('/dashboard')}>Voltar ao início</button></div>
      </div>
    );
  }

  const inSessionNames = new Set(session.exercises.map((e) => normName(e.name)));

  return (
    <div>
      <div className="card timer-box" style={{ marginBottom: 16 }}>
        <div className="faint">{session.workoutName}</div>
        <div className="t">{fmtDuration(elapsed)}</div>
        <div className="row" style={{ justifyContent: 'center', gap: 8, marginTop: 8 }}>
          <button className="btn" onClick={() => setAddModal(true)}>+ Adicionar exercício</button>
          <button className="btn btn-danger" onClick={() => setFinishModal(true)}>Finalizar treino</button>
        </div>
      </div>

      {!session.exercises.length ? (
        <div className="empty"><div className="big"><Icon name="dumbbell" size={38} /></div>Nenhum exercício ainda. Use "+ Adicionar exercício" acima.</div>
      ) : (
        session.exercises.map((ex, ei) => (
          <div className={'ex-card' + (ex.completed ? ' done' : '')} key={ei}>
            <div className="head">
              <div>
                <strong>{ex.name}</strong>
                <div className="planned">{ex.muscleGroup}{ex.plannedSummary ? ' · planejado ' + ex.plannedSummary : ''}</div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                {ex.sets.some((s) => (s.weightPlaceholder !== '' && s.weightPlaceholder != null) || (s.repsPlaceholder !== '' && s.repsPlaceholder != null)) && (
                  <button className="btn btn-sm" title="Preencher tudo com os valores da última vez" onClick={() => fillAllSetsFromPlaceholder(ei)}>Usar anteriores</button>
                )}
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, textTransform: 'none', fontSize: 12 }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={ex.completed} onChange={(e) => toggleDone(ei, e.target.checked)} /> feito
                </label>
                <button className="btn btn-sm btn-danger" title="Remover da sessão" onClick={() => removeExerciseFromSession(ei)}><Icon name="trash" /></button>
              </div>
            </div>
            <div className="set-row" style={{ gridTemplateColumns: '28px 1fr 1fr 1fr 30px' }}><span>#</span><span>Peso (kg)</span><span>Reps</span><span>Obs.</span><span></span></div>
            {ex.sets.map((set, si) => (
              <div className="set-row" key={si} style={{ gridTemplateColumns: '28px 1fr 1fr 1fr 30px' }}>
                <span>{set.setNumber}</span>
                <input type="number" step="0.5" value={set.weight} placeholder={set.weightPlaceholder !== '' && set.weightPlaceholder != null ? String(set.weightPlaceholder) : ''} onChange={(e) => updateSet(ei, si, 'weight', e.target.value)} />
                <input type="number" value={set.reps} placeholder={set.repsPlaceholder !== '' && set.repsPlaceholder != null ? String(set.repsPlaceholder) : ''} onChange={(e) => updateSet(ei, si, 'reps', e.target.value)} />
                <input type="text" value={set.notes} onChange={(e) => updateSet(ei, si, 'notes', e.target.value)} />
                {((set.weightPlaceholder !== '' && set.weightPlaceholder != null) || (set.repsPlaceholder !== '' && set.repsPlaceholder != null)) ? (
                  <button className="btn btn-sm" title="Usar valor da última vez" onClick={() => fillSetFromPlaceholder(ei, si)}><Icon name="undo" size={14} /></button>
                ) : <span></span>}
              </div>
            ))}
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn btn-sm" onClick={() => addSet(ei)}>+ Série</button>
              {ex.sets.length > 1 && <button className="btn btn-sm btn-ghost" onClick={() => removeSet(ei)}>- Série</button>}
            </div>
          </div>
        ))
      )}

      {addModal && (
        <Modal onClose={() => setAddModal(false)}>
          <div className="modal-head"><h2>Adicionar exercício</h2><button className="icon-btn" onClick={() => setAddModal(false)} aria-label="Fechar"><Icon name="x" /></button></div>
          <p className="faint">Escolha um exercício de outra ficha ou crie um avulso, só para este treino.</p>
          <div className="grid" style={{ gap: 8, maxHeight: 280, overflowY: 'auto', marginBottom: 14 }}>
            {library.length ? library.map((e) => {
              const already = inSessionNames.has(normName(e.name));
              return (
                <div key={e.key || e.id} className="list-item" style={{ cursor: already ? 'default' : 'pointer', opacity: already ? 0.45 : 1 }} onClick={() => !already && addLibraryExercise(e)}>
                  <div className="main"><h3>{e.name}</h3><div className="faint">{e.muscleGroup}{e.fromHistory ? ' · avulso de treino anterior' : ''}</div></div>
                  {already ? <span className="tag">já na sessão</span> : <Icon name="plus" size={16} />}
                </div>
              );
            }) : <div className="faint">Nenhum exercício cadastrado em fichas ainda.</div>}
          </div>
          <h3 style={{ fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700, margin: '0 0 8px' }}>Ou criar um avulso</h3>
          <div className="field"><label>Nome</label><input value={adhoc.name} onChange={(e) => setAdhoc({ ...adhoc, name: e.target.value })} placeholder="Ex: Crucifixo inverso" /></div>
          <div className="field">
            <label>Grupo muscular</label>
            <select value={adhoc.muscleGroup} onChange={(e) => setAdhoc({ ...adhoc, muscleGroup: e.target.value })}>
              {MUSCLE_GROUPS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div className="grid grid-2">
            <div className="field"><label>Séries</label><input type="number" min="1" value={adhoc.sets} onChange={(e) => setAdhoc({ ...adhoc, sets: e.target.value })} /></div>
            <div className="field"><label>Repetições</label><input type="number" min="1" value={adhoc.reps} onChange={(e) => setAdhoc({ ...adhoc, reps: e.target.value })} /></div>
          </div>
          <button className="btn btn-primary btn-block" onClick={addAdhocExercise}>Adicionar avulso à sessão</button>
        </Modal>
      )}

      {finishModal && (
        <Modal onClose={() => setFinishModal(false)}>
          <div className="modal-head"><h2>Finalizar treino</h2><button className="icon-btn" onClick={() => setFinishModal(false)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="field"><label>Nota geral da sessão (1–10)</label><input type="number" min="1" max="10" value={finishForm.rating} onChange={(e) => setFinishForm({ ...finishForm, rating: e.target.value })} /></div>
          <div className="field">
            <label>Nível de energia (1–10)</label>
            <input type="range" min="1" max="10" value={finishForm.energy} onChange={(e) => setFinishForm({ ...finishForm, energy: e.target.value })} />
            <div className="faint" style={{ textAlign: 'center' }}>Valor: {finishForm.energy}</div>
          </div>
          <div className="field"><label>Como você estava se sentindo?</label><textarea value={finishForm.feeling} onChange={(e) => setFinishForm({ ...finishForm, feeling: e.target.value })} placeholder="Ex: disposto, um pouco cansado..." /></div>
          <div className="field">
            <label>Academia</label>
            <select value={finishForm.gymId} onChange={(e) => setFinishForm({ ...finishForm, gymId: e.target.value })}>
              <option value="">— nenhuma —</option>
              {gyms.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div className="field"><label>Observações gerais</label><textarea value={finishForm.notes} onChange={(e) => setFinishForm({ ...finishForm, notes: e.target.value })} /></div>
          {!session.workoutId && session.exercises.length > 0 && (
            <div className="field">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, textTransform: 'none', fontSize: 14 }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={finishForm.saveAsWorkout} onChange={(e) => setFinishForm({ ...finishForm, saveAsWorkout: e.target.checked })} />
                Salvar este treino como ficha nova
              </label>
              {finishForm.saveAsWorkout && (
                <input style={{ marginTop: 8 }} value={finishForm.workoutName} onChange={(e) => setFinishForm({ ...finishForm, workoutName: e.target.value })} placeholder="Nome da ficha (ex: Treino A – Peito)" />
              )}
            </div>
          )}
          <button className="btn btn-primary btn-block" disabled={saving} onClick={finalize}>{saving ? 'Salvando...' : 'Salvar sessão'}</button>
        </Modal>
      )}
      {celebration && <CelebrationCard data={celebration} onClose={() => router.push('/dashboard')} />}
    </div>
  );
}
