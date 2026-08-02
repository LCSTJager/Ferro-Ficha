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

export function drawBarChart(ctx, w, h, labels, values, color, faintColor, textColor) {
  const padL = 30, padB = 26, padT = 10, padR = 8;
  const max = Math.max(1, ...values);
  const chartW = w - padL - padR, chartH = h - padT - padB;
  const barW = (chartW / labels.length) * 0.6;
  const gap = chartW / labels.length;
  ctx.strokeStyle = 'rgba(128,128,128,0.15)';
  ctx.beginPath();
  for (let i = 0; i <= 3; i++) {
    const y = padT + chartH - (chartH * i) / 3;
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
  }
  ctx.stroke();
  ctx.font = '10px sans-serif';
  labels.forEach((lab, i) => {
    const x = padL + gap * i + (gap - barW) / 2;
    const barH = (values[i] / max) * chartH;
    ctx.fillStyle = color;
    roundRect(ctx, x, padT + chartH - barH, barW, barH, 3);
    ctx.fillStyle = faintColor;
    ctx.textAlign = 'center';
    ctx.fillText(String(lab).slice(0, 6), x + barW / 2, h - 8);
    ctx.fillStyle = textColor;
    ctx.fillText(String(values[i]), x + barW / 2, padT + chartH - barH - 4);
  });
}

export function drawLineChart(ctx, w, h, labels, values, color, faintColor) {
  if (!values.length) {
    ctx.fillStyle = faintColor;
    ctx.font = '12px sans-serif';
    ctx.fillText('Sem dados suficientes', 10, h / 2);
    return;
  }
  const padL = 36, padB = 26, padT = 14, padR = 10;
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
  values.forEach((v, i) => {
    const x = padL + stepX * i;
    const y = padT + chartH - ((v - min) / (max - min || 1)) * chartH;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, 7);
    ctx.fill();
    ctx.fillStyle = faintColor;
    ctx.fillText(String(labels[i]).slice(0, 6), x, h - 8);
  });
}
