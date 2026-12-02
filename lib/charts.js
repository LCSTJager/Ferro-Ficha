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

function noData(ctx, h, faintColor) {
  ctx.fillStyle = faintColor;
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Sem dados para esse filtro', 10, h / 2);
}

export function drawBarChart(ctx, w, h, labels, values, color, faintColor, textColor) {
  if (!values.length) return noData(ctx, h, faintColor);
  const padL = 30, padB = 26, padT = 22, padR = 8;
  const max = Math.max(1, ...values);
  const chartW = w - padL - padR, chartH = h - padT - padB;
  const gap = chartW / labels.length;
  const barW = Math.min(gap * 0.6, 56);
  ctx.strokeStyle = 'rgba(128,128,128,0.15)';
  ctx.beginPath();
  for (let i = 0; i <= 3; i++) {
    const y = padT + chartH - (chartH * i) / 3;
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
  }
  ctx.stroke();
  ctx.font = '10px sans-serif';
  // com muitas barras, mostra só alguns rótulos para não amontoar
  const labelStep = Math.max(1, Math.ceil(36 / gap));
  labels.forEach((lab, i) => {
    const cx = padL + gap * i + gap / 2;
    const barH = (values[i] / max) * chartH;
    ctx.fillStyle = color;
    roundRect(ctx, cx - barW / 2, padT + chartH - barH, barW, barH, 3);
    ctx.textAlign = 'center';
    if (i % labelStep === 0) {
      ctx.fillStyle = faintColor;
      ctx.fillText(fitText(ctx, lab, Math.max(gap * labelStep - 4, 20)), cx, h - 8);
    }
    if (gap >= 26) {
      ctx.fillStyle = textColor;
      ctx.fillText(fmtNum(values[i]), cx, padT + chartH - barH - 4);
    }
  });
}

export function drawLineChart(ctx, w, h, labels, values, color, faintColor, textColor) {
  if (!values.length) return noData(ctx, h, faintColor);
  const padL = 36, padB = 26, padT = 18, padR = 14;
  const max = Math.max(1, ...values), min = Math.min(0, ...values);
  const chartW = w - padL - padR, chartH = h - padT - padB;
  const stepX = labels.length > 1 ? chartW / (labels.length - 1) : 0;
  ctx.strokeStyle = 'rgba(128,128,128,0.15)';
  ctx.beginPath();
  for (let i = 0; i <= 3; i++) {
    const y = padT + chartH - (chartH * i) / 3;
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  values.forEach((v, i) => {
    const x = padL + stepX * i;
    const y = padT + chartH - ((v - min) / (max - min || 1)) * chartH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  const labelStep = Math.max(1, Math.ceil(44 / (stepX || 44)));
  values.forEach((v, i) => {
    const x = padL + stepX * i;
    const y = padT + chartH - ((v - min) / (max - min || 1)) * chartH;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, 7);
    ctx.fill();
    if (i % labelStep === 0) {
      ctx.fillStyle = faintColor;
      ctx.fillText(fitText(ctx, labels[i], Math.max(stepX * labelStep - 4, 30)), x, h - 8);
    }
    // valor do primeiro, do último e do pico, sem poluir o resto da linha
    if (i === values.length - 1 || v === max) {
      ctx.fillStyle = textColor || faintColor;
      ctx.fillText(fmtNum(v), x, y - 7);
    }
  });
}
