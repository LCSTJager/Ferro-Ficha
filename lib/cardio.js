// Cardio = um exercício de tipo próprio, com uma única "série" que guarda
// tempo (minutos) e intensidade. Assim o resto do app (histórico, fichas,
// compartilhamento) continua enxergando `sets`, e o volume de carga não muda.
export const CARDIO_GROUP = 'Cardio';

export const INTENSITIES = [
  { v: 1, label: 'Leve' },
  { v: 2, label: 'Moderado' },
  { v: 3, label: 'Intenso' },
  { v: 4, label: 'Máximo' },
];

export const CARDIO_PRESETS = ['Esteira', 'Bicicleta', 'Elíptico', 'Corrida', 'Escada', 'Remo', 'Pular corda'];

export const isCardio = (ex) => ex?.kind === 'cardio';
export const intensityLabel = (v) => INTENSITIES.find((i) => i.v === Number(v))?.label || '';

// "30 min · Moderado" (aceita uma série de sessão ou planejada)
export function cardioText(set) {
  const min = parseFloat(set?.minutes);
  const parts = [];
  if (min > 0) parts.push(min + ' min');
  const lab = intensityLabel(set?.intensity);
  if (lab) parts.push(lab);
  return parts.join(' · ');
}

export const hasCardioValue = (set) => parseFloat(set?.minutes) > 0;

// valores saneados (fichas compartilhadas vêm de terceiros)
export function cleanCardioSet(s) {
  const m = Math.round(parseFloat(s?.minutes));
  const i = parseInt(s?.intensity);
  return {
    minutes: Math.min(Math.max(Number.isFinite(m) ? m : 20, 1), 600),
    intensity: INTENSITIES.some((x) => x.v === i) ? i : 2,
    reps: '',
    weight: '',
  };
}

// Linha de resumo de um exercício de sessão (histórico e visão do professor)
export function exerciseLine(ex) {
  const sets = ex.sets || [];
  if (isCardio(ex)) return cardioText(sets[0]) || 'sem registro';
  return sets
    .filter((set) => (set.weight !== '' && set.weight != null) || (set.reps !== '' && set.reps != null))
    .map((set) => `${set.reps || '—'}x${set.weight || '—'}kg`)
    .join(' · ') || 'sem séries registradas';
}
