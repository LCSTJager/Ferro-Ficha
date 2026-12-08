// Histórico por exercício: pega, nas sessões já salvas, a última vez que cada
// exercício foi realizado — em qualquer ficha ou treino livre — casando pelo nome.
// Serve de placeholder (peso/reps) no próximo treino e de biblioteca de exercícios
// (inclui os avulsos adicionados durante treinos anteriores).

export function normName(name) {
  return String(name || '').trim().toLowerCase();
}

export function setHasValue(set) {
  if (!set) return false;
  const w = set.weight !== '' && set.weight != null;
  const r = set.reps !== '' && set.reps != null;
  return w || r;
}

// Retorna Map<nomeNormalizado, { name, muscleGroup, sets }> com a ocorrência mais
// recente de cada exercício que teve ao menos uma série preenchida.
export async function fetchExerciseHistory(supabase, limit = 80) {
  const { data, error } = await supabase
    .from('sessions')
    .select('exercises,start_time')
    .order('start_time', { ascending: false })
    .limit(limit);
  if (error) throw error;

  const map = new Map();
  (data || []).forEach((s) => {
    (s.exercises || []).forEach((ex) => {
      const key = normName(ex.name);
      if (!key || map.has(key)) return;
      const sets = ex.sets || [];
      if (!sets.some(setHasValue)) return;
      map.set(key, { name: ex.name, muscleGroup: ex.muscleGroup, sets });
    });
  });
  return map;
}

// Monta as séries de um exercício que vai entrar na sessão. A quantidade de séries
// vem do planejado (ou da última vez, se não houver plano); peso e reps entram só
// como placeholder — o último valor registrado tem prioridade sobre o planejado.
// A observação (Obs.) da última vez também vem como dica.
export function buildSetsWithPlaceholders(plannedSets, lastSets) {
  const planned = plannedSets && plannedSets.length ? plannedSets : null;
  const last = lastSets && lastSets.length ? lastSets : null;
  const base = planned || (last ? last.map((s) => ({ reps: s.reps, weight: s.weight })) : [{ reps: 10, weight: '' }]);

  return base.map((ps, i) => {
    const prev = last && setHasValue(last[i]) ? last[i] : null;
    const weight = prev && prev.weight !== '' && prev.weight != null ? prev.weight : ps.weight;
    const reps = prev && prev.reps !== '' && prev.reps != null ? prev.reps : ps.reps;
    return {
      setNumber: i + 1,
      weight: '',
      reps: '',
      weightPlaceholder: weight === '' || weight == null ? '' : weight,
      repsPlaceholder: reps === '' || reps == null ? '' : reps,
      notesPlaceholder: prev && prev.notes && String(prev.notes).trim() ? prev.notes : '', // observação da última vez
      notes: '',
    };
  });
}
