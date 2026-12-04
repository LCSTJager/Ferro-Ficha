import { getCssVar } from '@/lib/utils';

function roundRect(ctx, x, y, w, h, r) {
  if (h <= 0) h = 0.1;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

export function fmtNum(v) {
  const n = Number(v) || 0;
  if (Math.abs(n) >= 10000) return (n / 1000).toFixed(0).replace('.', ',') + 'k';
  if (Math.abs(n) >= 1000) return (n / 1000).toFixed(1).replace('.', ',') + 'k';
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

// Corta o texto com "…" para caber na largura disponível.
function fitText(ctx, text, maxW) {
  let t = String(text);
  if (ctx.measureText(t).width <= maxW) return t;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

// x do rótulo, mantido dentro da área visível
function labelX(ctx, text, x, w) {
  const half = ctx.measureText(text).width / 2;
  return Math.min(Math.max(x, half + 2), w - half - 2);
}

function noData(ctx, h, faintColor) {
  ctx.fillStyle = faintColor;
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Sem dados para esse filtro', 10, h / 2);
}

// cor + transparência (aceita #rrggbb; qualquer outro formato cai num cinza neutro)
function withAlpha(color, hex2) {
  return /^#[0-9a-f]{6}$/i.test(color) ? color + hex2 : hex2 === '00' ? 'rgba(128,128,128,0)' : 'rgba(128,128,128,0.2)';
}

// ---- escala "bonita" e linhas de referência -------------------------------------------
function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}
function niceScale(min, max, target = 3) {
  if (max <= min) max = min + 1;
  const step = niceStep((max - min) / target);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 1000; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { lo, hi, ticks };
}

// Largura reservada à esquerda para os valores do eixo
function axisWidth(ctx, ticks) {
  ctx.font = '10px sans-serif';
  return Math.max(26, Math.ceil(Math.max(...ticks.map((t) => ctx.measureText(fmtNum(t)).width))) + 12);
}

// Linhas horizontais com o valor de cada uma, mais uma linha tracejada da média.
function drawGuides(ctx, w, padL, padR, padT, chartH, scale, faintColor, values, avgColor) {
  ctx.font = '10px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  scale.ticks.forEach((v) => {
    const y = padT + chartH - ((v - scale.lo) / (scale.hi - scale.lo)) * chartH;
    ctx.strokeStyle = v === 0 ? 'rgba(128,128,128,0.38)' : 'rgba(128,128,128,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();
    ctx.fillStyle = faintColor;
    ctx.fillText(fmtNum(v), padL - 6, y);
  });
  let avgLabel = () => {};
  if (values.length >= 3) {
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const y = padT + chartH - ((avg - scale.lo) / (scale.hi - scale.lo)) * chartH;
    if (y >= padT && y <= padT + chartH) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = avgColor;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.restore();
      avgLabel = () => {
        ctx.font = '10px sans-serif';
        const txt = 'média ' + fmtNum(avg);
        const tw = ctx.measureText(txt).width;
        // vai para o lado em que a linha de dados está mais longe da média
        const yAt = (v) => padT + chartH - ((v - scale.lo) / (scale.hi - scale.lo)) * chartH;
        const right = Math.abs(yAt(values[values.length - 1]) - y) >= Math.abs(yAt(values[0]) - y);
        const bx = right ? w - padR - tw - 8 : padL + 2;
        ctx.fillStyle = getCssVar('--surface') || '#1E2126';
        ctx.globalAlpha = 0.9;
        roundRect(ctx, bx, y - 18, tw + 8, 14, 4);
        ctx.globalAlpha = 1;
        ctx.fillStyle = avgColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, bx + 4, y - 11);
        ctx.textBaseline = 'alphabetic';
      };
    }
  }
  ctx.textBaseline = 'alphabetic';
  return avgLabel;
}

// Balão com o detalhe do ponto tocado
function drawTip(ctx, w, x, yTop, text) {
  ctx.font = 'bold 11px sans-serif';
  const tw = ctx.measureText(text).width;
  const bw = tw + 18, bh = 24;
  const bx = Math.min(Math.max(x - bw / 2, 4), w - bw - 4);
  const by = Math.max(2, yTop - bh - 8);
  ctx.fillStyle = getCssVar('--surface3') || '#2E333A';
  roundRect(ctx, bx, by, bw, bh, 8);
  ctx.strokeStyle = getCssVar('--border') || '#34383F';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 8) : ctx.rect(bx, by, bw, bh);
  ctx.stroke();
  ctx.fillStyle = getCssVar('--text') || '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);
  ctx.textBaseline = 'alphabetic';
}

const tipText = (label, value, unit) =>
  label + ' · ' + Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + (unit ? ' ' + unit : '');

// opts: { hi: índice destacado, unit: texto da unidade para o balão }
// Devolve o x central de cada ponto, para o toque descobrir qual foi escolhido.
export function drawBarChart(ctx, w, h, labels, values, color, faintColor, textColor, opts = {}) {
  if (!values.length) { noData(ctx, h, faintColor); return []; }
  const { hi = null, unit = '' } = opts;
  const padB = 26, padT = 24, padR = 8;
  const max = Math.max(1, ...values);
  const scale = niceScale(0, max);
  const padL = axisWidth(ctx, scale.ticks);
  const chartW = w - padL - padR, chartH = h - padT - padB;
  const gap = chartW / labels.length;
  const barW = Math.min(gap * 0.6, 56);
  const avgLabel = drawGuides(ctx, w, padL, padR, padT, chartH, scale, faintColor, values, color);
  ctx.font = '10px sans-serif';
  // com muitas barras, mostra só alguns rótulos para não amontoar
  const labelStep = Math.max(1, Math.ceil(36 / gap));
  const xs = [];
  let tip = null;
  labels.forEach((lab, i) => {
    const cx = padL + gap * i + gap / 2;
    xs.push(cx);
    const barH = (values[i] / scale.hi) * chartH;
    const top = padT + chartH - barH;
    ctx.globalAlpha = hi == null || hi === i ? 1 : 0.4;
    ctx.fillStyle = color;
    roundRect(ctx, cx - barW / 2, top, barW, barH, 3);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    if (i % labelStep === 0) {
      ctx.fillStyle = faintColor;
      const t = fitText(ctx, lab, Math.max(gap * labelStep - 4, 20));
      ctx.fillText(t, labelX(ctx, t, cx, w), h - 8);
    }
    if (gap >= 26 && hi == null) {
      ctx.fillStyle = textColor;
      ctx.fillText(fmtNum(values[i]), cx, top - 4);
    }
    if (hi === i) tip = { x: cx, y: top, text: tipText(lab, values[i], unit) };
  });
  avgLabel();
  if (tip) drawTip(ctx, w, tip.x, tip.y, tip.text);
  return xs;
}

export function drawLineChart(ctx, w, h, labels, values, color, faintColor, textColor, opts = {}) {
  if (!values.length) { noData(ctx, h, faintColor); return []; }
  const { hi = null, unit = '', zoom = false } = opts;
  const padB = 26, padT = 24, padR = 14;
  let rawMax = Math.max(1, ...values), rawMin = Math.min(0, ...values);
  if (zoom) { // eixo ajustado aos valores (medidas do corpo mudam pouco: começar do zero deixaria a linha reta)
    const mn = Math.min(...values), mx = Math.max(...values);
    const pad = Math.max((mx - mn) * 0.3, mx * 0.015);
    rawMin = mn - pad; rawMax = mx + pad;
  }
  const scale = niceScale(rawMin, rawMax);
  const padL = axisWidth(ctx, scale.ticks) + 4;
  const chartW = w - padL - padR, chartH = h - padT - padB;
  const stepX = labels.length > 1 ? chartW / (labels.length - 1) : 0;
  const yOf = (v) => padT + chartH - ((v - scale.lo) / (scale.hi - scale.lo || 1)) * chartH;
  const avgLabel = drawGuides(ctx, w, padL, padR, padT, chartH, scale, faintColor, values, color);
  const xOf = (i) => (labels.length > 1 ? padL + stepX * i : padL + chartW / 2);
  // área suave sob a linha
  const grad = ctx.createLinearGradient(0, padT, 0, padT + chartH);
  grad.addColorStop(0, withAlpha(color, '55'));
  grad.addColorStop(1, withAlpha(color, '00'));
  ctx.beginPath();
  values.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
  ctx.lineTo(xOf(values.length - 1), yOf(scale.lo));
  ctx.lineTo(xOf(0), yOf(scale.lo));
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  values.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
  ctx.stroke();
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  const labelStep = Math.max(1, Math.ceil(44 / (stepX || 44)));
  const xs = [];
  let tip = null;
  values.forEach((v, i) => {
    const x = xOf(i), y = yOf(v);
    xs.push(x);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, hi === i ? 5 : 3, 0, 7);
    ctx.fill();
    if (i % labelStep === 0) {
      ctx.fillStyle = faintColor;
      const t = fitText(ctx, labels[i], Math.max(stepX * labelStep - 4, 30));
      ctx.fillText(t, labelX(ctx, t, x, w), h - 8);
    }
    // sem toque: valor do último e do pico, sem poluir o resto da linha
    if (hi == null && (i === values.length - 1 || v === rawMax)) {
      ctx.fillStyle = textColor || faintColor;
      ctx.fillText(fmtNum(v), x, y - 7);
    }
    if (hi === i) tip = { x, y, text: tipText(labels[i], v, unit) };
  });
  avgLabel();
  if (tip) {
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(128,128,128,0.6)';
    ctx.beginPath();
    ctx.moveTo(tip.x, padT);
    ctx.lineTo(tip.x, padT + chartH);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 5, 0, 7);
    ctx.fill();
    drawTip(ctx, w, tip.x, tip.y, tip.text);
  }
  return xs;
}
