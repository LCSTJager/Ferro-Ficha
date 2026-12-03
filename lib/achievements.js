// Gamificação: compara o volume do treino com coisas do dia a dia e detecta novos recordes.
import { normName } from '@/lib/history';

// [kg, no singular (com artigo), no plural (sem artigo)] — pesos aproximados
const OBJECTS = [
  [4, 'um gato adulto', 'gatos adultos'],
  [13, 'um botijão de gás cheio', 'botijões de gás cheios'],
  [50, 'um saco de cimento', 'sacos de cimento'],
  [75, 'uma pessoa adulta', 'pessoas adultas'],
  [150, 'uma moto', 'motos'],
  [300, 'um urso-pardo', 'ursos-pardos'],
  [600, 'uma vaca', 'vacas'],
  [1000, 'um carro popular', 'carros populares'],
  [1500, 'um hipopótamo', 'hipopótamos'],
  [2000, 'um rinoceronte-branco', 'rinocerontes-brancos'],
  [5000, 'um elefante-africano', 'elefantes-africanos'],
  [10000, 'um caminhão', 'caminhões'],
  [14000, 'um ônibus urbano', 'ônibus urbanos'],
  [30000, 'uma baleia-jubarte', 'baleias-jubarte'],
  [180000, 'um Boeing 747 vazio', 'Boeings 747 vazios'],
];

// {v} = volume formatado, {obj} = "um caminhão" ou "2 caminhões"
const TEMPLATES = [
  'Caramba! Você levantou {v}. É tipo levantar {obj}!',
  'Parabéns! {v} movimentados hoje. Isso é o peso de {obj}.',
  'Máquina! {v} no total. Dá pra comparar com {obj}.',
  'Treino pesado! Foram {v}, o equivalente a {obj}.',
  'Sem moleza: {v} hoje, mais ou menos o peso de {obj}.',
  'Olha o que você fez: {v}. Tem o peso de {obj} nessa conta.',
  'Hoje você carregou {v}. Foi como erguer {obj} do chão.',
  '{v} levantados. Se fosse mudança, dava pra tirar {obj} do lugar.',
  'Isso é força: {v} em um treino, no nível de {obj}.',
];

const LOW_TEMPLATES = [
  'Todo treino conta. {v} levantados hoje, e a constância faz o resto.',
  '{v} hoje. Treino feito vale mais que treino perfeito.',
];

const fmt = (kg) => Math.round(kg).toLocaleString('pt-BR') + ' kg';

function pickIndex(length) {
  let last = -1;
  try { last = parseInt(localStorage.getItem('ferroficha_last_phrase') ?? '-1', 10); } catch { /* sem storage */ }
  let i = Math.floor(Math.random() * length);
  if (length > 1 && i === last) i = (i + 1) % length;
  try { localStorage.setItem('ferroficha_last_phrase', String(i)); } catch { /* sem storage */ }
  return i;
}

// Escolhe o maior objeto que cabe no volume; se couber várias vezes, diz quantas.
export function describeVolume(volumeKg) {
  const v = Math.max(0, Number(volumeKg) || 0);
  let found = null;
  for (const o of OBJECTS) if (v >= o[0]) found = o;
  if (!found) {
    const t = LOW_TEMPLATES[pickIndex(LOW_TEMPLATES.length)];
    return { text: t.replace('{v}', fmt(v)), object: null };
  }
  const n = Math.floor(v / found[0]);
  const obj = n >= 2 ? `${n} ${found[2]}` : found[1];
  const t = TEMPLATES[pickIndex(TEMPLATES.length)];
  return { text: t.replace('{v}', fmt(v)).replace('{obj}', obj), object: found[1] };
}

const maxWeight = (sets) => Math.max(0, ...(sets || []).map((s) => parseFloat(s.weight) || 0));

// Recordes: exercícios cuja maior carga hoje passou a maior carga de antes.
// Primeira vez que o exercício aparece não conta (senão tudo seria recorde).
export async function findNewRecords(supabase, exercises) {
  try {
    const { data, error } = await supabase.from('sessions').select('exercises').order('start_time', { ascending: false }).limit(300);
    if (error) throw error;
    const prior = new Map();
    (data || []).forEach((s) => (s.exercises || []).forEach((ex) => {
      const key = normName(ex.name);
      const m = maxWeight(ex.sets);
      if (key && m > (prior.get(key) || 0)) prior.set(key, m);
    }));
    const records = [];
    (exercises || []).forEach((ex) => {
      const p = prior.get(normName(ex.name));
      const m = maxWeight(ex.sets);
      if (p && m > p) records.push({ name: ex.name, kg: m, prev: p });
    });
    return records.sort((a, b) => b.kg - a.kg).slice(0, 5);
  } catch {
    return []; // sem recordes é melhor do que travar o fim do treino
  }
}
