'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import { toast } from '@/lib/toast';
import { CATEGORIES, MUSCLE_GROUPS, plannedSummary, uid } from '@/lib/utils';

export default function WorkoutsPage() {
  const supabase = createClient();
  const [workouts, setWorkouts] = useState([]);
  const [loading, setLoading] = useState(true);

  // ficha em edição (null = fechado)
  const [draft, setDraft] = useState(null); // {id?, name, category, customCategory, description, exercises:[]}
  // exercício em edição dentro da ficha (null = fechado)
  const [exDraft, setExDraft] = useState(null); // {index:null|number, name, muscleGroup, notes, sets:[{reps,weight}]}

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase.from('workouts').select('*').order('created_at', { ascending: false });
    if (error) toast('Erro ao carregar treinos.', 'error');
    setWorkouts(data || []);
    setLoading(false);
  }

  function openNew() {
    setDraft({ name: '', category: 'Push', customCategory: '', description: '', exercises: [] });
  }
  function openEdit(w) {
    setDraft({
      id: w.id,
      name: w.name,
      category: CATEGORIES.includes(w.category) ? w.category : '__custom__',
      customCategory: CATEGORIES.includes(w.category) ? '' : w.category,
      description: w.description || '',
      exercises: JSON.parse(JSON.stringify(w.exercises || [])),
    });
  }

  async function duplicate(w) {
    const copy = {
      name: w.name + ' (cópia)',
      category: w.category,
      description: w.description,
      exercises: (w.exercises || []).map((e) => ({ ...e, id: uid() })),
    };
    const { error } = await supabase.from('workouts').insert(copy);
    if (error) { toast('Erro ao duplicar.', 'error'); return; }
    toast('Treino duplicado.');
    load();
  }

  async function remove(id) {
    if (!confirm('Excluir este treino? Sessões já registradas no histórico não serão apagadas.')) return;
    const { error } = await supabase.from('workouts').delete().eq('id', id);
    if (error) { toast('Erro ao excluir.', 'error'); return; }
    toast('Treino excluído.');
    load();
  }

  async function saveWorkout() {
    if (!draft.name.trim()) { toast('Dê um nome ao treino.', 'error'); return; }
    const category = draft.category === '__custom__' ? (draft.customCategory.trim() || 'Personalizada') : draft.category;
    const payload = { name: draft.name.trim(), category, description: draft.description.trim(), exercises: draft.exercises };
    if (draft.id) {
      const { error } = await supabase.from('workouts').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', draft.id);
      if (error) { toast('Erro ao salvar.', 'error'); return; }
    } else {
      const { error } = await supabase.from('workouts').insert(payload);
      if (error) { toast('Erro ao salvar.', 'error'); return; }
    }
    setDraft(null);
    toast('Treino salvo.', 'success');
    load();
  }

  // -------- exercícios dentro da ficha em edição --------
  function moveExercise(i, dir) {
    const arr = [...draft.exercises];
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    setDraft({ ...draft, exercises: arr });
  }
  function removeExercise(i) {
    const arr = [...draft.exercises];
    arr.splice(i, 1);
    setDraft({ ...draft, exercises: arr });
  }
  function openNewExercise() {
    setExDraft({ index: null, name: '', muscleGroup: MUSCLE_GROUPS[0], notes: '', sets: [{ reps: 10, weight: '' }] });
  }
  function openEditExercise(i) {
    const e = draft.exercises[i];
    setExDraft({ index: i, name: e.name, muscleGroup: e.muscleGroup, notes: e.notes || '', sets: JSON.parse(JSON.stringify(e.plannedSets)) });
  }
  function updateDraftSet(i, field, value) {
    const sets = [...exDraft.sets];
    sets[i] = { ...sets[i], [field]: field === 'weight' ? value : (parseInt(value) || 1) };
    setExDraft({ ...exDraft, sets });
  }
  function addDraftSet() {
    const last = exDraft.sets[exDraft.sets.length - 1];
    setExDraft({ ...exDraft, sets: [...exDraft.sets, { reps: last ? last.reps : 10, weight: last ? last.weight : '' }] });
  }
  function removeDraftSet(i) {
    if (exDraft.sets.length <= 1) return;
    const sets = [...exDraft.sets];
    sets.splice(i, 1);
    setExDraft({ ...exDraft, sets });
  }
  function saveExercise() {
    if (!exDraft.name.trim()) { toast('Dê um nome ao exercício.', 'error'); return; }
    const ex = {
      id: exDraft.index != null ? draft.exercises[exDraft.index].id : uid(),
      name: exDraft.name.trim(),
      muscleGroup: exDraft.muscleGroup,
      notes: exDraft.notes.trim(),
      plannedSets: exDraft.sets.map((s) => ({ reps: parseInt(s.reps) || 1, weight: s.weight === '' || s.weight == null ? '' : parseFloat(s.weight) })),
    };
    const arr = [...draft.exercises];
    if (exDraft.index != null) arr[exDraft.index] = ex;
    else arr.push(ex);
    setDraft({ ...draft, exercises: arr });
    setExDraft(null);
  }

  return (
    <div>
      <div className="section-title"><h2>Treinos</h2><button className="btn btn-primary" onClick={openNew}>+ Novo treino</button></div>

      {loading ? (
        <div className="empty">Carregando...</div>
      ) : !workouts.length ? (
        <div className="empty"><div className="big"><Icon name="clipboard" size={38} /></div>Nenhum treino cadastrado. Crie o primeiro!</div>
      ) : (
        <div className="grid" style={{ gap: 10 }}>
          {workouts.map((w) => (
            <div key={w.id} className="list-item">
              <div className="main">
                <h3>{w.name}</h3>
                <div className="faint">{w.category} · {(w.exercises || []).length} exercícios {w.description ? '· ' + w.description : ''}</div>
              </div>
              <div className="actions">
                <button className="btn btn-sm" onClick={() => openEdit(w)} title="Editar"><Icon name="edit" /></button>
                <button className="btn btn-sm" onClick={() => duplicate(w)} title="Duplicar"><Icon name="copy" /></button>
                <button className="btn btn-sm btn-danger" onClick={() => remove(w.id)} title="Excluir"><Icon name="trash" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {draft && !exDraft && (
        <Modal onClose={() => setDraft(null)}>
          <div className="modal-head"><h2>{draft.id ? 'Editar treino' : 'Novo treino'}</h2><button className="icon-btn" onClick={() => setDraft(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="field"><label>Nome do treino</label><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ex: Push Day A" /></div>
          <div className="grid grid-2">
            <div className="field">
              <label>Categoria</label>
              <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                <option value="__custom__">Personalizada...</option>
              </select>
            </div>
            {draft.category === '__custom__' && (
              <div className="field"><label>Nome da categoria</label><input value={draft.customCategory} onChange={(e) => setDraft({ ...draft, customCategory: e.target.value })} /></div>
            )}
          </div>
          <div className="field"><label>Descrição (opcional)</label><textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>

          <div className="section-title" style={{ marginTop: 6 }}>
            <h3 style={{ fontSize: 16, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Exercícios</h3>
            <button className="btn btn-sm" onClick={openNewExercise}>+ Adicionar</button>
          </div>
          {!draft.exercises.length ? (
            <div className="faint" style={{ padding: '8px 0' }}>Nenhum exercício ainda.</div>
          ) : (
            draft.exercises.map((ex, i) => (
              <div className="ex-row" key={ex.id}>
                <div className="top">
                  <div>
                    <strong>{ex.name}</strong>
                    <div className="meta">{ex.muscleGroup} · {plannedSummary(ex.plannedSets)}</div>
                  </div>
                  <div className="row">
                    <div className="reorder-btns">
                      <button className="btn btn-sm" disabled={i === 0} onClick={() => moveExercise(i, -1)} title="Subir"><Icon name="up" /></button>
                      <button className="btn btn-sm" disabled={i === draft.exercises.length - 1} onClick={() => moveExercise(i, 1)} title="Descer"><Icon name="down" /></button>
                    </div>
                    <button className="btn btn-sm" onClick={() => openEditExercise(i)} title="Editar"><Icon name="edit" /></button>
                    <button className="btn btn-sm btn-danger" onClick={() => removeExercise(i)} title="Remover"><Icon name="trash" /></button>
                  </div>
                </div>
                {ex.notes ? <div className="meta">{ex.notes}</div> : null}
              </div>
            ))
          )}

          <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={saveWorkout}>Salvar treino</button>
        </Modal>
      )}

      {draft && exDraft && (
        <Modal onClose={() => setExDraft(null)}>
          <div className="modal-head"><h2>{exDraft.index != null ? 'Editar exercício' : 'Novo exercício'}</h2><button className="icon-btn" onClick={() => setExDraft(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="field"><label>Nome</label><input value={exDraft.name} onChange={(e) => setExDraft({ ...exDraft, name: e.target.value })} placeholder="Ex: Supino reto" /></div>
          <div className="field">
            <label>Grupo muscular</label>
            <select value={exDraft.muscleGroup} onChange={(e) => setExDraft({ ...exDraft, muscleGroup: e.target.value })}>
              {MUSCLE_GROUPS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <label>Séries planejadas <span className="faint" style={{ textTransform: 'none' }}>(cada série pode ter peso e reps diferentes)</span></label>
          <div className="set-row" style={{ gridTemplateColumns: '28px 1fr 1fr 32px', marginBottom: 4 }}>
            <span></span><span>Reps</span><span>Peso (kg)</span><span></span>
          </div>
          {exDraft.sets.map((s, i) => (
            <div className="set-row" style={{ gridTemplateColumns: '28px 1fr 1fr 32px' }} key={i}>
              <span>{i + 1}</span>
              <input type="number" min="1" value={s.reps} onChange={(e) => updateDraftSet(i, 'reps', e.target.value)} />
              <input type="number" step="0.5" value={s.weight} onChange={(e) => updateDraftSet(i, 'weight', e.target.value)} />
              <button className="btn btn-sm btn-danger" disabled={exDraft.sets.length <= 1} onClick={() => removeDraftSet(i)} title="Remover série"><Icon name="x" /></button>
            </div>
          ))}
          <button className="btn btn-sm" style={{ margin: '6px 0 12px' }} onClick={addDraftSet}>+ Adicionar série</button>
          <div className="field"><label>Observações</label><textarea value={exDraft.notes} onChange={(e) => setExDraft({ ...exDraft, notes: e.target.value })} /></div>
          <button className="btn btn-primary btn-block" onClick={saveExercise}>Salvar exercício</button>
        </Modal>
      )}
    </div>
  );
}
