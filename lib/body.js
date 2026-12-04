// Medidas corporais: zonas do boneco, dicas de medição e cálculos de saúde.

export const ZONES = [
  { key: 'neck', label: 'Pescoço', short: 'Pescoço', cols: ['neck'],
    tip: 'Logo abaixo da laringe (pomo de adão), fita na horizontal, cabeça reta e olhando para frente.' },
  { key: 'shoulders', label: 'Ombros', short: 'Ombros', cols: ['shoulders'],
    tip: 'Fita ao redor dos deltoides, passando pela parte mais larga dos ombros e pelo meio do peito. Braços relaxados ao lado do corpo.' },
  { key: 'chest', label: 'Peitoral', short: 'Peito', cols: ['chest'],
    tip: 'Na altura dos mamilos, fita passando por baixo das axilas e reta nas costas. Meça depois de expirar normalmente, sem prender o ar.' },
  { key: 'arm', label: 'Braço', short: 'Braço', cols: ['arm_l', 'arm_r'], sides: true,
    tip: 'No ponto médio entre o ombro (ponta do acrômio) e o cotovelo. Meça sempre do mesmo jeito: relaxado ou contraído. Escolha um e mantenha.' },
  { key: 'forearm', label: 'Antebraço', short: 'Antebraço', cols: ['forearm_l', 'forearm_r'], sides: true,
    tip: 'No ponto mais grosso do antebraço, perto do cotovelo, com o braço estendido e a mão aberta e relaxada.' },
  { key: 'waist', label: 'Cintura', short: 'Cintura', cols: ['waist'],
    tip: 'Ponto médio entre a última costela e o topo do osso do quadril (na prática, perto do umbigo). Fita na horizontal, sem apertar, depois de expirar. Não encolha a barriga.' },
  { key: 'hip', label: 'Quadril', short: 'Quadril', cols: ['hip'],
    tip: 'Na parte mais larga dos glúteos, vista de lado, com os pés juntos e a fita bem na horizontal.' },
  { key: 'thigh', label: 'Coxa', short: 'Coxa', cols: ['thigh_l', 'thigh_r'], sides: true,
    tip: 'No ponto médio entre a dobra da virilha e o joelho, em pé e com o peso distribuído nas duas pernas.' },
  { key: 'calf', label: 'Panturrilha', short: 'Pantur.', cols: ['calf_l', 'calf_r'], sides: true,
    tip: 'No ponto mais grosso da panturrilha, em pé, com o peso distribuído nas duas pernas.' },
];

export const COL_LABEL = {
  neck: 'Pescoço', shoulders: 'Ombros', chest: 'Peitoral', waist: 'Cintura', hip: 'Quadril',
  arm_l: 'Esquerdo', arm_r: 'Direito', forearm_l: 'Esquerdo', forearm_r: 'Direito',
  thigh_l: 'Esquerda', thigh_r: 'Direita', calf_l: 'Esquerda', calf_r: 'Direita',
};

export const GENERAL_TIPS = [
  'Use fita métrica flexível e não elástica, sem apertar a pele.',
  'Meça de manhã, em jejum e antes de treinar: o músculo "incha" depois do treino e o resultado engana.',
  'Meça sempre no mesmo ponto e do mesmo jeito. A constância vale mais do que a precisão.',
  'Em caso de dúvida, meça duas vezes e use a média.',
  'Medidas mudam devagar: registre a cada 2 a 4 semanas. O peso pode ser semanal.',
];

export const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
export const fmtN = (v, d = 1) => (v == null ? '–' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d }));
export const parseInput = (s) => {
  const n = parseFloat(String(s).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

// Última (e penúltima) medida preenchida de cada coluna. `rows` vem em ordem crescente de data.
export function latestByCol(rows) {
  const out = {};
  for (const r of rows) {
    for (const k of Object.keys(r)) {
      if (['id', 'user_id', 'measured_on', 'created_at', 'updated_at'].includes(k)) continue;
      if (r[k] == null) continue;
      const v = Number(r[k]);
      out[k] = { last: v, date: r.measured_on, prev: out[k]?.last ?? null, prevDate: out[k]?.date ?? null, first: out[k]?.first ?? v };
    }
  }
  return out;
}

// série histórica de uma coluna
export const seriesOf = (rows, col) => rows.filter((r) => r[col] != null).map((r) => ({ date: r.measured_on, value: Number(r[col]) }));

export const dayMonth = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
export const longDate = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
export const todayISO = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

// ---------------------------------------------------------------------------
// Cálculos (referências da OMS)
// ---------------------------------------------------------------------------
export const bmi = (kg, cm) => (kg && cm ? kg / Math.pow(cm / 100, 2) : null);

export function bmiClass(v) {
  if (v == null) return null;
  if (v < 18.5) return { label: 'Abaixo do peso', tone: 'warn' };
  if (v < 25) return { label: 'Peso normal', tone: 'ok' };
  if (v < 30) return { label: 'Sobrepeso', tone: 'warn' };
  if (v < 35) return { label: 'Obesidade grau I', tone: 'bad' };
  if (v < 40) return { label: 'Obesidade grau II', tone: 'bad' };
  return { label: 'Obesidade grau III', tone: 'bad' };
}

// faixa de peso com IMC entre 18,5 e 24,9 para a altura
export const healthyRange = (cm) => (cm ? [18.5 * Math.pow(cm / 100, 2), 24.9 * Math.pow(cm / 100, 2)] : null);

// relação cintura-quadril: risco aumentado acima de 0,90 (homens) e 0,85 (mulheres)
export function whr(waist, hip, sex) {
  if (!waist || !hip) return null;
  const v = waist / hip;
  const limit = sex === 'f' ? 0.85 : 0.9;
  return { value: v, limit, tone: v > limit ? 'warn' : 'ok', label: v > limit ? 'Risco aumentado' : 'Dentro do esperado' };
}

// relação cintura-altura: manter abaixo de 0,5 é a referência mais usada
export function whtr(waist, height) {
  if (!waist || !height) return null;
  const v = waist / height;
  return { value: v, tone: v < 0.5 ? 'ok' : v < 0.6 ? 'warn' : 'bad', label: v < 0.5 ? 'Dentro do esperado' : v < 0.6 ? 'Atenção' : 'Risco elevado' };
}

// circunferência da cintura (OMS): atenção a partir de 94 cm (H) / 80 cm (M); risco elevado a partir de 102 / 88
export function waistRisk(waist, sex) {
  if (!waist) return null;
  const [a, b] = sex === 'f' ? [80, 88] : [94, 102];
  return waist >= b ? { tone: 'bad', label: 'Risco muito aumentado' } : waist >= a ? { tone: 'warn', label: 'Risco aumentado' } : { tone: 'ok', label: 'Sem risco aumentado' };
}
