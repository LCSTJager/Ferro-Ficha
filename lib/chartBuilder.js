// Criador de gráficos: define o que dá para escolher e calcula os dados a partir das sessões.
import { monthLabel } from '@/lib/utils';

export const METRICS = {
  sessions: { label: 'Treinos realizados', unit: 'treinos', level: 'any' },
  volume: { label: 'Volume (kg × reps)', unit: 'kg', level: 'exercise' },
  sets: { label: 'Séries feitas', unit: 'séries', level: 'exercise' },
  reps: { label: 'Repetições', unit: 'reps', level: 'exercise' },
  exercises: { label: 'Exercícios realizados', unit: 'exercícios', level: 'exercise' },
  maxload: { label: 'Carga máxima', unit: 'kg', level: 'exercise' },
  duration: { label: 'Duração média', unit: 'min', level: 'session' },
  rating: { label: 'Nota média', unit: 'nota', level: 'session' },
};

// time: eixo em ordem cronológica; cat: categorias ordenadas do maior para o menor.
export const GROUPS = {
  month: { label: 'Mês', kind: 'time', level: 'session' },
  week: { label: 'Semana', kind: 'time', level: 'session' },
  session: { label: 'Cada treino', kind: 'time', level: 'session' },
  weekday: { label: 'Dia da semana', kind: 'fixed', level: 'session' },
  workout: { label: 'Ficha', kind: 'cat', level: 'session' },
  gym: { label: 'Academia', kind: 'cat', level: 'session' },
  muscle: { label: 'Grupo muscular', kind: 'cat', level: 'exercise' },
  exercise: { label: 'Exercício', kind: 'cat', level: 'exercise' },
};

export const PERIODS = { 30: 'Últimos 30 dias', 90: 'Últimos 90 dias', 180: 'Últimos 6 meses', 365: 'Último ano', 0: 'Todo o período' };
export const COLORS = { accent: 'Dourado', accent2: 'Azul', success: 'Verde' };
export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const DEFAULT_CONFIG = { title: '', metric: 'sessions', groupBy: 'month', type: 'bar', period: 180, muscle: '', exercise: '', color: 'accent' };

// Config vem do banco (jsonb): garante que só valores conhecidos passam.
export function normalizeConfig(raw) {
  const c = { ...DEFAULT_CONFIG, ...(raw || {}) };
  if (!METRICS[c.metric]) c.metric = DEFAULT_CONFIG.metric;
  if (!GROUPS[c.groupBy]) c.groupBy = DEFAULT_CONFIG.groupBy;
  if (!['bar', 'line'].includes(c.type)) c.type = 'bar';
  c.period = PERIODS[c.period] != null ? Number(c.period) : DEFAULT_CONFIG.period;
  if (!COLORS[c.color]) c.color = 'accent';
  c.title = String(c.title || '').slice(0, 80);
  c.muscle = String(c.muscle || '');
  c.exercise = String(c.exercise || '');
  return c;
}

// Métrica por sessão (duração, nota) não faz sentido separada por grupo/exercício.
export function groupAllowed(metric, groupBy) {
  return !(METRICS[metric].level === 'session' && GROUPS[groupBy].level === 'exercise');
}

export function autoTitle(c) {
  return `${METRICS[c.metric].label} por ${GROUPS[c.groupBy].label.toLowerCase()}`;
}

export function describe(c) {
  const parts = [METRICS[c.metric].unit, PERIODS[c.period].toLowerCase()];
  if (c.muscle) parts.push(c.muscle);
  if (c.exercise) parts.push(c.exercise);
  return parts.join(' · ');
}

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const hasValue = (s) => (s.weight !== '' && s.weight != null) || (s.reps !== '' && s.reps != null);
const pad = (n) => String(n).padStart(2, '0');
const mKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1);
const dKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function weekStart(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // segunda-feira
  return x;
}

// Retorna { labels, values }.
export function computeChart(rawConfig, sessions, gyms = []) {
  const c = normalizeConfig(rawConfig);
  const metric = METRICS[c.metric];
  const group = GROUPS[c.groupBy];
  const gymName = new Map((gyms || []).map((g) => [g.id, g.name]));
  const since = c.period ? Date.now() - c.period * 86400000 : 0;

  const acc = new Map(); // chave -> { label, sum, count, max, ids:Set, order }
  const bucket = (key, label, order) => {
    if (!acc.has(key)) acc.set(key, { label, sum: 0, count: 0, max: 0, ids: new Set(), order });
    return acc.get(key);
  };

  (sessions || []).forEach((s) => {
    const when = new Date(s.start_time);
    if (since && when.getTime() < since) return;

    let exs = s.exercises || [];
    if (c.muscle) exs = exs.filter((e) => e.muscleGroup === c.muscle);
    if (c.exercise) exs = exs.filter((e) => e.name === c.exercise);
    if ((c.muscle || c.exercise) && !exs.length) return;

    // chave do eixo quando o agrupamento é por sessão
    let sessionKey = null;
    if (group.level === 'session') {
      if (c.groupBy === 'month') sessionKey = [mKey(when), monthLabel(mKey(when)), mKey(when)];
      else if (c.groupBy === 'week') { const w = weekStart(when); sessionKey = [dKey(w), pad(w.getDate()) + '/' + pad(w.getMonth() + 1), dKey(w)]; }
      else if (c.groupBy === 'session') sessionKey = [s.id, pad(when.getDate()) + '/' + pad(when.getMonth() + 1), when.getTime()];
      else if (c.groupBy === 'weekday') sessionKey = [String(when.getDay()), WEEKDAYS[when.getDay()], (when.getDay() + 6) % 7];
      else if (c.groupBy === 'workout') sessionKey = [s.workout_name || 'Treino livre', s.workout_name || 'Treino livre', 0];
      else if (c.groupBy === 'gym') sessionKey = [s.gym_id || '-', gymName.get(s.gym_id) || 'Sem academia', 0];
    }

    if (metric.level === 'session' || (c.metric === 'sessions' && sessionKey)) {
      const b = bucket(...sessionKey);
      b.ids.add(s.id);
      if (c.metric === 'duration') { b.sum += num(s.duration_sec) / 60; b.count += 1; }
      if (c.metric === 'rating' && s.overall_rating != null) { b.sum += num(s.overall_rating); b.count += 1; }
      return;
    }

    exs.forEach((ex) => {
      const sets = (ex.sets || []).filter(hasValue);
      let key, label, order = 0;
      if (sessionKey) [key, label, order] = sessionKey;
      else if (c.groupBy === 'muscle') { key = label = ex.muscleGroup || 'Sem grupo'; }
      else { key = label = ex.name || 'Exercício'; }
      const b = bucket(key, label, order);
      b.ids.add(s.id);
      b.count += 1;
      if (c.metric === 'volume') b.sum += sets.reduce((t, x) => t + num(x.reps) * num(x.weight), 0);
      if (c.metric === 'sets') b.sum += sets.length;
      if (c.metric === 'reps') b.sum += sets.reduce((t, x) => t + num(x.reps), 0);
      if (c.metric === 'exercises') b.sum += 1;
      if (c.metric === 'maxload') b.max = Math.max(b.max, ...sets.map((x) => num(x.weight)), 0);
    });
  });

  const valueOf = (b) => {
    if (c.metric === 'sessions') return b.ids.size;
    if (c.metric === 'maxload') return b.max;
    if (c.metric === 'duration' || c.metric === 'rating') return b.count ? Math.round((b.sum / b.count) * 10) / 10 : 0;
    return Math.round(b.sum * 10) / 10;
  };

  let rows = [...acc.entries()].map(([key, b]) => ({ key, label: b.label, value: valueOf(b), order: b.order }));

  if (group.kind === 'cat') {
    rows.sort((a, b) => b.value - a.value);
    rows = rows.slice(0, 10);
  } else if (c.groupBy === 'weekday') {
    const byDay = new Map(rows.map((r) => [r.label, r.value]));
    rows = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: WEEKDAYS[d], value: byDay.get(WEEKDAYS[d]) || 0 }));
  } else {
    rows.sort((a, b) => (a.order > b.order ? 1 : -1));
    if (c.groupBy === 'month' && rows.length > 1) rows = fillMonths(rows);
    rows = rows.slice(-40);
  }
  return { labels: rows.map((r) => r.label), values: rows.map((r) => r.value) };
}

// Meses sem treino aparecem com zero em vez de sumirem do eixo.
function fillMonths(rows) {
  const keys = rows.map((r) => r.key).sort();
  const [y0, m0] = keys[0].split('-').map(Number);
  const [y1, m1] = keys[keys.length - 1].split('-').map(Number);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const out = [];
  for (let y = y0, m = m0; y < y1 || (y === y1 && m <= m1); m === 12 ? (y++, (m = 1)) : m++) {
    const k = y + '-' + pad(m);
    out.push(byKey.get(k) || { key: k, label: monthLabel(k), value: 0, order: k });
  }
  return out;
}
