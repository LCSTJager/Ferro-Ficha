export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
}

export const CATEGORIES = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body'];
export const MUSCLE_GROUPS = [
  'Peito', 'Costas', 'Ombro', 'Bíceps', 'Tríceps', 'Quadríceps', 'Posterior',
  'Glúteos', 'Panturrilha', 'Abdômen', 'Antebraço', 'Trapézio', 'Corpo Todo',
];

export function fmtDate(iso) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function fmtDateTime(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
export function fmtDuration(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h > 0 ? String(h).padStart(2, '0') + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

export function plannedSummary(plannedSets) {
  if (plannedSets?.length && plannedSets[0].minutes !== undefined) { // cardio
    const m = parseFloat(plannedSets[0].minutes);
    const lab = ['', 'Leve', 'Moderado', 'Intenso', 'Máximo'][Number(plannedSets[0].intensity)] || '';
    return [m > 0 && m + ' min', lab].filter(Boolean).join(' · ');
  }
  if (!plannedSets || !plannedSets.length) return 'sem séries definidas';
  return plannedSets.length + ' séries: ' + plannedSets
    .map((s) => (s.weight !== '' && s.weight != null ? `${s.reps}×${s.weight}kg` : `${s.reps}reps`))
    .join(', ');
}

export function calcSessionVolume(exercises) {
  return (exercises || []).reduce(
    (total, ex) =>
      total +
      (ex.sets || []).reduce((sum, set) => {
        const w = parseFloat(set.weight) || 0;
        const r = parseFloat(set.reps) || 0;
        return sum + w * r;
      }, 0),
    0
  );
}

export function monthKey(iso) {
  const d = new Date(iso);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
export function monthLabel(key) {
  const [y, m] = key.split('-');
  const names = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  return names[parseInt(m) - 1] + '/' + y.slice(2);
}
export function lastNMonthKeys(n) {
  const arr = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const dd = new Date(d.getFullYear(), d.getMonth() - i, 1);
    arr.push(dd.getFullYear() + '-' + String(dd.getMonth() + 1).padStart(2, '0'));
  }
  return arr;
}

export function getCssVar(name) {
  if (typeof window === 'undefined') return '#F2B705';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#F2B705';
}

export function normalizeImportedWorkouts(workouts) {
  (workouts || []).forEach((w) => {
    (w.exercises || []).forEach((ex) => {
      if (!Array.isArray(ex.plannedSets)) {
        const count = ex.plannedSets || 1;
        const reps = ex.plannedReps || 10;
        const weight = ex.plannedLoad || '';
        ex.plannedSets = Array.from({ length: count }, () => ({ reps, weight }));
        delete ex.plannedReps;
        delete ex.plannedLoad;
      }
    });
  });
  return workouts;
}
const ACTIVE_SESSION_KEY = 'ferroficha_active_session';
export function loadActiveSession() {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.error('Erro ao ler sessão ativa do localStorage:', err);
    return null;
  }
}
// Retorna true/false — confere se o dado realmente foi gravado, em vez de
// só tentar salvar e torcer.
export function saveActiveSession(session) {
  try {
    const json = JSON.stringify(session);
    localStorage.setItem(ACTIVE_SESSION_KEY, json);
    const check = localStorage.getItem(ACTIVE_SESSION_KEY);
    return check === json;
  } catch (err) {
    console.error('Erro ao salvar sessão ativa no localStorage:', err);
    return false;
  }
}
export function clearActiveSession() {
  try {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch (err) {
    console.error('Erro ao limpar sessão ativa do localStorage:', err);
  }
}
