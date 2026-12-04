'use client';
import { ZONES, fmtN } from '@/lib/body';

// Figura anatômica estilizada (frente e costas), um corpo para cada sexo.
// Silhueta escura com as divisões dos grupos musculares em linhas claras.
// Cada região é tocável; os valores mais recentes aparecem em etiquetas ao lado.
const VW = 360;
const CX = 180;
const P = {
  m: { sw: 60, chest: 50, waist: 37, hip: 43, delt: [15, 20], hair: false, bust: false },
  f: { sw: 48, chest: 41, waist: 30, hip: 51, delt: [12, 16], hair: true, bust: true },
};

const ease = (t) => (1 - Math.cos(Math.PI * t)) / 2;
const lerp = (a, b, t) => a + (b - a) * t;
const pt = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

// meia-largura do tronco em cada altura
function hw(p, y) {
  const k = [[96, p.sw - 8], [124, p.chest], [170, (p.chest + p.waist) / 2 + 1], [200, p.waist], [246, p.hip], [282, p.hip * 0.8]];
  if (y <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (y <= k[i][0]) {
      const [y0, w0] = k[i - 1];
      const [y1, w1] = k[i];
      return lerp(w0, w1, ease((y - y0) / (y1 - y0)));
    }
  }
  return k[k.length - 1][1];
}

// faixa do tronco entre duas alturas (polígono simétrico); `slope` inclui o trapézio do pescoço ao ombro
function torso(p, y0, y1, slope) {
  const L = [];
  const R = [];
  if (slope) { L.push([CX - 13, 78]); R.push([CX + 13, 78]); L.push([CX - (p.sw - 12), 92]); R.push([CX + (p.sw - 12), 92]); }
  for (let y = Math.max(y0, slope ? 96 : y0); y <= y1; y += 4) { const w = hw(p, y); L.push([CX - w, y]); R.push([CX + w, y]); }
  const w1 = hw(p, y1);
  L.push([CX - w1, y1]); R.push([CX + w1, y1]);
  const f = (a) => a.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`);
  return 'M' + f(L).join(' L') + ' L' + f(R.reverse()).join(' L') + ' Z';
}

// membro afilado: de `a` até `b`, com largura variando por [t, largura] (coordenadas relativas ao centro, lado direito)
function limb(a, b, widths, n = 16) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const nx = -dy / len, ny = dx / len;
  const wAt = (t) => {
    for (let i = 1; i < widths.length; i++) {
      if (t <= widths[i][0]) { const [t0, w0] = widths[i - 1]; const [t1, w1] = widths[i]; return lerp(w0, w1, ease((t - t0) / (t1 - t0 || 1))); }
    }
    return widths[widths.length - 1][1];
  };
  const A = [], B = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y] = pt(a, b, t), w = wAt(t) / 2;
    A.push([x + nx * w, y + ny * w]); B.push([x - nx * w, y - ny * w]);
  }
  const f = (arr) => arr.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`);
  return 'M' + f(A).join(' L') + ' L' + f(B.reverse()).join(' L') + ' Z';
}

function geometry(p) {
  const S = [p.sw - 4, 100], E = [p.sw + 8, 172], W = [p.sw + 22, 240], H = [p.sw + 29, 268];
  const T0 = [p.hip * 0.52, 264], K = [17, 356], An = [14, 436];
  return {
    S, E, W, H, T0, K, An,
    arm: limb(S, E, [[0, 20], [0.3, 21], [0.7, 17], [1, 13]]),
    forearm: limb(E, W, [[0, 14], [0.22, 16], [1, 8]]),
    hand: limb(W, H, [[0, 9], [0.5, 12], [1, 3]], 8),
    thigh: limb(T0, K, [[0, p.hip * 0.82], [0.35, p.hip * 0.8], [1, 22]]),
    calf: limb(K, An, [[0, 22], [0.28, 26], [1, 10]]),
    neck: `M0,60 L10,60 L14,86 L0,86 Z`,
  };
}

// linhas de divisão muscular (lado direito, relativas ao centro)
function seams(p, view) {
  const { sw, chest, waist, hip } = p;
  const g = geometry(p);
  const along = (a, b, t0, t1, off = 0) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    const [x0, y0] = pt(a, b, t0), [x1, y1] = pt(a, b, t1);
    return `M${(x0 - (dy / len) * off).toFixed(1)},${(y0 + (dx / len) * off).toFixed(1)} L${(x1 - (dy / len) * off).toFixed(1)},${(y1 + (dx / len) * off).toFixed(1)}`;
  };
  if (view === 'front') {
    return [
      `M3,86 L3,262`, // linha central
      `M4,104 C22,99 38,100 ${sw - 12},104`, // clavícula
      p.bust ? `M5,152 C14,164 32,164 ${chest - 4},146` : `M5,150 C20,158 ${chest - 14},154 ${chest - 3},128`, // borda inferior do peitoral
      `M${sw - 17},104 C${sw - 7},114 ${sw - 6},124 ${sw - 9},134`, // deltoide
      `M${sw + 2},116 C${sw + 8},140 ${sw + 6},156 ${sw + 6},170`, // bíceps
      // abdômen
      `M3,168 L${waist * 0.48},168`, `M3,184 L${waist * 0.5},184`, `M3,200 L${waist * 0.5},200`, `M3,216 L${waist * 0.46},216`,
      `M${waist * 0.5},162 C${waist * 0.55 + 1},186 ${waist * 0.52},206 ${waist * 0.44},232`, // borda do reto abdominal
      `M${chest - 8},144 l-7,5 M${chest - 6},154 l-8,5 M${chest - 4},164 l-8,5`, // serrátil
      `M${hip - 12},236 C${hip - 24},250 14,262 3,270`, // V inguinal
      along(g.E, g.W, 0.1, 0.85), // antebraço
      along(g.T0, g.K, 0.08, 0.92, 4), // vasto lateral
      `M${g.K[0] - 8},${g.K[1] - 26} C${g.K[0] - 12},${g.K[1] - 14} ${g.K[0] - 10},${g.K[1] - 4} ${g.K[0] - 4},${g.K[1] + 2}`, // gota do vasto medial
      along(g.K, g.An, 0.06, 0.55, -3), // tibial
      `M${g.K[0] - 2},${g.K[1] - 2} C${g.K[0] + 6},${g.K[1] - 6} ${g.K[0] + 8},${g.K[1] - 6} ${g.K[0] + 10},${g.K[1] - 2}`, // joelho
    ];
  }
  return [
    `M3,82 L3,256`, // coluna
    `M3,82 C22,88 36,94 ${sw - 11},99`, // trapézio (alto)
    `M${sw - 13},101 C${sw - 24},128 12,150 3,172`, // trapézio (baixo)
    `M${sw - 17},104 C${sw - 7},114 ${sw - 6},124 ${sw - 9},134`, // deltoide posterior
    `M${chest - 2},134 C${chest + 2},158 ${waist + 6},182 ${waist - 8},204`, // grande dorsal
    `M${sw - 2},130 C${sw + 8},148 ${sw + 6},160 ${sw + 6},170`, // tríceps
    `M5,178 C11,196 11,214 6,236`, // eretores
    // glúteos
    `M3,250 C12,240 ${hip - 12},242 ${hip - 3},258`, `M${hip - 3},258 C${hip - 2},276 24,288 3,280`, `M4,291 C16,294 28,290 ${hip * 0.7},284`,
    along(g.E, g.W, 0.1, 0.85), // antebraço
    along(g.T0, g.K, 0.1, 0.9, 0), // posterior da coxa
    `M${g.K[0] - 4},${g.K[1] + 4} C${g.K[0] - 6},${g.K[1] + 20} ${g.K[0] - 4},${g.K[1] + 38} ${g.K[0] - 2},${g.K[1] + 52}`, // gastrocnêmio
    `M${g.K[0] + 7},${g.K[1] + 4} C${g.K[0] + 9},${g.K[1] + 20} ${g.K[0] + 7},${g.K[1] + 38} ${g.K[0] + 3},${g.K[1] + 52}`,
  ];
}

const val = (latest, col) => latest[col]?.last;
function chipText(zone, latest) {
  if (zone.sides) {
    const l = val(latest, zone.cols[0]);
    const r = val(latest, zone.cols[1]);
    if (l == null && r == null) return null;
    return `${fmtN(l)} / ${fmtN(r)}`;
  }
  const v = val(latest, zone.cols[0]);
  return v == null ? null : fmtN(v);
}

export default function BodyFigure({ sex = 'm', view = 'front', latest, onPick, active }) {
  const p = P[sex] || P.m;
  const g = geometry(p);
  const lines = seams(p, view);
  const has = (key) => ZONES.find((z) => z.key === key).cols.some((c) => latest[c]);
  const z = (key) => ({
    className: 'bz' + (has(key) ? ' has' : '') + (active === key ? ' sel' : ''),
    role: 'button', tabIndex: 0, 'aria-label': ZONES.find((x) => x.key === key).label,
    onClick: () => onPick(key),
    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(key); } },
  });
  const mirror = `translate(${CX},0) scale(-1,1)`;
  const right = `translate(${CX},0)`;
  const halves = [right, mirror];
  const [dw, dh] = p.delt;

  // lados do corpo que cada região cobre; uma região tem várias formas
  const limbZones = [['arm', g.arm], ['forearm', g.forearm], ['thigh', g.thigh], ['calf', g.calf]];

  const chips = [
    ['neck', 'L', 72, CX - 6, 74],
    ['arm', 'L', 142, CX - lerp(g.S[0], g.E[0], 0.5), lerp(g.S[1], g.E[1], 0.5)],
    ['forearm', 'L', 212, CX - lerp(g.E[0], g.W[0], 0.5), lerp(g.E[1], g.W[1], 0.5)],
    ['thigh', 'L', 312, CX - lerp(g.T0[0], g.K[0], 0.55), lerp(g.T0[1], g.K[1], 0.55)],
    ['shoulders', 'R', 100, CX + p.sw - 6, 104],
    ['chest', 'R', 134, CX + p.chest * 0.55, 134],
    ['waist', 'R', 196, CX + p.waist * 0.6, 196],
    ['hip', 'R', 250, CX + p.hip * 0.6, 250],
    ['calf', 'R', 396, CX + lerp(g.K[0], g.An[0], 0.5), lerp(g.K[1], g.An[1], 0.5)],
  ];

  return (
    <svg className="body-fig" viewBox={`0 0 ${VW} 470`} role="group" aria-label="Figura do corpo com as medidas">
      {/* silhueta */}
      <g className="fb">
        <path d={torso(p, 96, 282, true)} />
        {p.hair && view === 'back' && <path className="fhair" d={`M${CX - 9},44 C${CX - 16},70 ${CX - 12},112 ${CX},130 C${CX + 12},112 ${CX + 16},70 ${CX + 9},44 Z`} />}
        <ellipse cx={CX} cy={38} rx={19} ry={25} />
        {p.hair
          ? <>
              <path className="fhair" d={`M${CX - 21},40 C${CX - 24},10 ${CX + 22},6 ${CX + 21},40 C${CX + 17},26 ${CX - 15},26 ${CX - 21},40 Z`} />
              {view === 'front'
                ? <path className="fhair" d={`M${CX + 16},22 C${CX + 40},24 ${CX + 40},62 ${CX + 30},96 C${CX + 24},70 ${CX + 22},44 ${CX + 14},34 Z`} />
                : <path className="fhair" d={`M${CX - 8},16 C${CX},4 ${CX + 14},8 ${CX + 6},18 Z`} />}
            </>
          : <path className="fhair" d={`M${CX - 20},34 C${CX - 22},8 ${CX + 22},8 ${CX + 20},34 C${CX + 14},22 ${CX - 14},22 ${CX - 20},34 Z`} />}
        {halves.map((t, i) => (
          <g key={i} transform={t}>
            <path d={g.neck} />
            <ellipse cx={p.sw - 6} cy={103} rx={dw} ry={dh} />
            <path d={g.arm} /><path d={g.forearm} /><path d={g.hand} />
            <path d={g.thigh} /><path d={g.calf} />
            <ellipse cx={19} cy={448} rx={11} ry={6.5} transform="rotate(8 19 448)" />
          </g>
        ))}
      </g>

      {/* regiões tocáveis (invisíveis; ganham cor quando há medida) */}
      <g {...z('chest')}><path className="bt" d={torso(p, 100, 166, true)} /></g>
      <g {...z('waist')}><path className="bt" d={torso(p, 169, 223)} /></g>
      <g {...z('hip')}><path className="bt" d={torso(p, 226, 282)} /></g>
      {halves.map((t, i) => (
        <g key={i} transform={t}>
          <g {...z('neck')}><path className="bt" d={g.neck} /></g>
          <g {...z('shoulders')}><ellipse className="bt" cx={p.sw - 6} cy={103} rx={dw} ry={dh} /></g>
          {limbZones.map(([k, d]) => <g key={k} {...z(k)}><path className="bt" d={d} /></g>)}
        </g>
      ))}

      {/* divisões musculares */}
      <g className="fl" pointerEvents="none">
        {halves.map((t, i) => <g key={i} transform={t}>{lines.map((d, j) => <path key={j} d={d} />)}</g>)}
      </g>

      {chips.map(([key, side, y, ax, ay]) => {
        const zone = ZONES.find((x) => x.key === key);
        const text = chipText(zone, latest);
        const left = side === 'L';
        const x = left ? 4 : VW - 4;
        const edge = left ? 86 : VW - 86;
        return (
          <g key={key} className={'bz-chip' + (text ? ' has' : '')} onClick={() => onPick(key)} role="button" tabIndex={0} aria-label={zone.label}
             onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(key); } }}>
            <line className="bz-lead" x1={edge} y1={y} x2={ax} y2={ay} />
            <circle className="bz-dot" cx={ax} cy={ay} r={2.6} />
            <rect x={left ? x - 2 : x - 80} y={y - 17} width={82} height={34} rx={8} fill="transparent" />
            <text className="bz-lab" x={x} y={y - 4} textAnchor={left ? 'start' : 'end'}>{zone.short}</text>
            <text className="bz-val" x={x} y={y + 11} textAnchor={left ? 'start' : 'end'}>{text ? text + ' cm' : '+ medir'}</text>
          </g>
        );
      })}
    </svg>
  );
}
