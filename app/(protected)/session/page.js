'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import { toast } from '@/lib/toast';
import {
  fmtDuration, loadActiveSession, saveActiveSession, clearActiveSession,
  calcSessionVolume, plannedSummary, uid, MUSCLE_GROUPS,
} from '@/lib/utils';

export default function SessionPage() {
  const supabase = createClient();
  const router = useRouter();
  const [session, setSession] = useState(undefined); // undefined = ainda não carregou, null = não há sessão
  const [elapsed, setElapsed] = useState(0);
  const [gyms, setGyms] = useState([]);
  const [library, setLibrary] = useState([]); // exercícios de todas as fichas, deduplicados
  const [addModal, setAddModal] = useState(false);
  const [adhoc, setAdhoc] = useState({ name: '', muscleGroup: MUSCLE_GROUPS[0], sets: 3, reps: 10 });
  const [finishModal, setFinishModal] = useState(false);
  const [finishForm, setFinishForm] = useState({ rating: 8, energy: 7, feeling: '', gymId: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const tickRef = useRef(null);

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
    const map = new Map();
    (w || []).forEach((wk) => (wk.exercises || []).forEach((e) => { if (!map.has(e.name)) map.set(e.name, e); }));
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
    sets.push({ setNumber: sets.length + 1, weight: last ? last.weight : '', reps: last ? last.reps : 10, notes: '' });
    persist(next);
  }
  function removeSet(ei) {
    const next = structuredClone(session);
    next.exercises[ei].sets.pop();
    persist(next);
  }
  function toggleDone(ei, val) {
    const next = structuredClone(session);
    next.exercises[ei].completed = val;
    persist(next);
  }
  function removeExerciseFromSession(ei) {
    if (!confirm(`Remover "${session.exercises[ei].name}" desta sessão? As séries já registradas dele se perdem.`)) return;
    const next = structuredClone(session);
    next.exercises.splice(ei, 1);
    persist(next);
  }
  function addLibraryExercise(e) {
    const plannedSets = e.plannedSets || [];
    const next = structuredClone(session);
    next.exercises.push({
      exerciseId: e.id, name: e.name, muscleGroup: e.muscleGroup,
      plannedSummary: plannedSummary(plannedSets),
      completed: false,
      sets: plannedSets.length
        ? plannedSets.map((ps, i) => ({ setNumber: i + 1, weight: ps.weight === '' || ps.weight == null ? '' : ps.weight, reps: ps.reps, notes: '' }))
        : [{ setNumber: 1, weight: '', reps: 10, notes: '' }],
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
    next.exercises.push({
      exerciseId: uid(), name: adhoc.name.trim(), muscleGroup: adhoc.muscleGroup,
      plannedSummary: plannedSummary(Array.from({ length: sets }, () => ({ reps, weight: '' }))),
      completed: false,
      sets: Array.from({ length: sets }, (_, i) => ({ setNumber: i + 1, weight: '', reps, notes: '' })),
    });
    persist(next);
    setAddModal(false);
    setAdhoc({ name: '', muscleGroup: MUSCLE_GROUPS[0], sets: 3, reps: 10 });
    toast('Exercício avulso adicionado.', 'success');
  }

  async function finalize() {
    setSaving(true);
    const endTime = new Date().toISOString();
    const payload = {
      workout_id: session.workoutId,
      workout_name: session.workoutName,
      gym_id: finishForm.gymId || null,
      start_time: session.startTime,
      end_time: endTime,
      duration_sec: Math.round((new Date(endTime) - new Date(session.startTime)) / 1000),
      overall_rating: parseInt(finishForm.rating) || null,
      energy_level: parseInt(finishForm.energy) || null,
      feeling: finishForm.feeling.trim(),
      notes: finishForm.notes.trim(),
      exercises: session.exercises,
      total_volume: calcSessionVolume(session.exercises),
    };
    const { error } = await supabase.from('sessions').insert(payload);
    setSaving(false);
    if (error) { toast('Erro ao salvar sessão.', 'error'); return; }
    clearActiveSession();
    setFinishModal(false);
    toast('Treino registrado! 💪', 'success');
    router.push('/dashboard');
  }

  if (session === undefined) return <div className="empty">Carregando...</div>;

  if (!session) {
    return (
      <div className="empty">
        <div className="big">🏋️</div>Nenhum treino em andamento.
        <div style={{ marginTop: 14 }}><button className="btn btn-primary" onClick={() => router.push('/dashboard')}>Voltar ao início</button></div>
      </div>
    );
  }

  const inSessionNames = new Set(session.exercises.map((e) => e.name));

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
        <div className="empty"><div className="big">🆓</div>Nenhum exercício ainda. Use "+ Adicionar exercício" acima.</div>
      ) : (
        session.exercises.map((ex, ei) => (
          <div className={'ex-card' + (ex.completed ? ' done' : '')} key={ei}>
            <div className="head">
              <div>
                <strong>{ex.name}</strong>
                <div className="planned">{ex.muscleGroup}{ex.plannedSummary ? ' · planejado ' + ex.plannedSummary : ''}</div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, textTransform: 'none', fontSize: 12 }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={ex.completed} onChange={(e) => toggleDone(ei, e.target.checked)} /> feito
                </label>
                <button className="btn btn-sm btn-danger" title="Remover da sessão" onClick={() => removeExerciseFromSession(ei)}>🗑️</button>
              </div>
            </div>
            <div className="set-row"><span>#</span><span>Peso (kg)</span><span>Reps</span><span>Obs.</span></div>
            {ex.sets.map((set, si) => (
              <div className="set-row" key={si}>
                <span>{set.setNumber}</span>
                <input type="number" step="0.5" value={set.weight} onChange={(e) => updateSet(ei, si, 'weight', e.target.value)} />
                <input type="number" value={set.reps} onChange={(e) => updateSet(ei, si, 'reps', e.target.value)} />
                <input type="text" value={set.notes} onChange={(e) => updateSet(ei, si, 'notes', e.target.value)} />
              </div>
            ))}
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn btn-sm" onClick={() => addSet(ei)}>+ Série</button>
              {ex.sets.length > 1 && <button className="btn btn-sm btn-ghost" onClick={() => removeSet(ei)}>− Série</button>}
            </div>
          </div>
        ))
      )}

      {addModal && (
        <Modal onClose={() => setAddModal(false)}>
          <div className="modal-head"><h2>Adicionar exercício</h2><button className="icon-btn" onClick={() => setAddModal(false)}>✕</button></div>
          <p className="faint">Escolha um exercício de outra ficha ou crie um avulso, só para este treino.</p>
          <div className="grid" style={{ gap: 8, maxHeight: 280, overflowY: 'auto', marginBottom: 14 }}>
            {library.length ? library.map((e) => {
              const already = inSessionNames.has(e.name);
              return (
                <div key={e.id} className="list-item" style={{ cursor: already ? 'default' : 'pointer', opacity: already ? 0.45 : 1 }} onClick={() => !already && addLibraryExercise(e)}>
                  <div className="main"><h3>{e.name}</h3><div className="faint">{e.muscleGroup}</div></div>
                  {already ? <span className="tag">já na sessão</span> : <span>➕</span>}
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
          <div className="modal-head"><h2>Finalizar treino</h2><button className="icon-btn" onClick={() => setFinishModal(false)}>✕</button></div>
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
          <button className="btn btn-primary btn-block" disabled={saving} onClick={finalize}>{saving ? 'Salvando...' : 'Salvar sessão'}</button>
        </Modal>
      )}
    </div>
  );
}
