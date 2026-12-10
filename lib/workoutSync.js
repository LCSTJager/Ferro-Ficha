// Compara a sessão em andamento com a ficha de origem e, se o usuário quiser,
// reescreve a ficha para ficar igual ao que ele fez.
// A ligação é pelo id do exercício: a sessão guarda o id da ficha (exerciseId);
// ao substituir, o novo exercício guarda `replacedFrom` = id do exercício da ficha.
import { isCardio } from '@/lib/cardio';

const has = (v) => v !== '' && v != null;

// → [{ type: 'added' | 'removed' | 'replaced' | 'sets', ... }]  (vazio = nada mudou)
export function diffWorkout(workoutExs, sessionExs) {
  const wk = workoutExs || [];
  const byId = new Map(wk.map((e) => [e.id, e]));
  const seen = new Set();
  const changes = [];
  (sessionExs || []).forEach((ex) => {
    const base = byId.get(ex.exerciseId);
    if (base) {
      seen.add(base.id);
      const from = (base.plannedSets || []).length;
      const to = ex.sets.length;
      if (from !== to && !isCardio(ex)) changes.push({ type: 'sets', name: ex.name, from, to });
      return;
    }
    const old = ex.replacedFrom ? byId.get(ex.replacedFrom) : null;
    if (old && !seen.has(old.id)) {
      seen.add(old.id);
      changes.push({ type: 'replaced', from: old.name, to: ex.name });
      return;
    }
    changes.push({ type: 'added', name: ex.name });
  });
  wk.forEach((e) => { if (!seen.has(e.id)) changes.push({ type: 'removed', name: e.name }); });
  return changes;
}

export function describeChange(c) {
  if (c.type === 'added') return '+ ' + c.name;
  if (c.type === 'removed') return '− ' + c.name;
  if (c.type === 'replaced') return c.from + ' → ' + c.to;
  return c.name + ': ' + c.from + ' → ' + c.to + (c.to === 1 ? ' série' : ' séries');
}

function plannedFromSession(ex, basePlanned = []) {
  if (isCardio(ex)) {
    return ex.sets.map((s) => ({ minutes: parseFloat(s.minutes) || 20, intensity: s.intensity || 2, reps: '', weight: '' }));
  }
  return ex.sets.map((s, i) => ({
    reps: has(s.reps) ? s.reps : has(s.repsPlaceholder) ? s.repsPlaceholder : (basePlanned[i]?.reps ?? 10),
    weight: has(s.weight) ? s.weight : (basePlanned[i]?.weight ?? ''),
  }));
}

// Exercícios novos da ficha, na ordem da sessão. O que não mudou fica intacto
// (as cargas planejadas de hoje não sobrescrevem as da ficha).
export function applySessionToWorkout(workoutExs, sessionExs) {
  const byId = new Map((workoutExs || []).map((e) => [e.id, e]));
  return sessionExs.map((ex) => {
    const base = byId.get(ex.exerciseId);
    const out = base
      ? { ...base }
      : { id: ex.exerciseId, name: ex.name, muscleGroup: ex.muscleGroup, notes: '', ...(isCardio(ex) ? { kind: 'cardio' } : {}) };
    if (!base || (base.plannedSets || []).length !== ex.sets.length) out.plannedSets = plannedFromSession(ex, base?.plannedSets);
    if (ex.groupId) out.groupId = ex.groupId; else delete out.groupId;
    return out;
  });
}
