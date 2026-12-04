'use client';
import { ZONES, fmtN } from '@/lib/body';

// Boneco de manequim em SVG (visão frontal), com um formato para cada sexo.
// Cada região é tocável. Os valores mais recentes aparecem em etiquetas ao lado.
const CX = 170;
const P = {
  m: { sw: 58, chest: 54, waist: 40, hip: 44, shoulder: 15, arm: 17, fore: 13, thigh: 30, calf: 21, hair: false },
  f: { sw: 48, chest: 45, waist: 32, hip: 52, shoulder: 12.5, arm: 14, fore: 11, thigh: 31, calf: 20, hair: true },
};

const ease = (t) => (1 - Math.cos(Math.PI * t)) / 2;

function halfWidth(p, y) {
  const k = [[84, p.sw], [112, p.chest], [178, p.waist], [226, p.hip], [256, p.hip * 0.82]];
  if (y <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (y <= k[i][0]) {
      const [y0, w0] = k[i - 1];
      const [y1, w1] = k[i];
      return w0 + (w1 - w0) * ease((y - y0) / (y1 - y0));
    }
  }
  return k[k.length - 1][1];
}

function band(p, y0, y1) {
  const left = [];
  const right = [];
  for (let y = y0; y <= y1; y += 4) {
    const w = halfWidth(p, y);
    left.push(`${(CX - w).toFixed(1)},${y}`);
    right.push(`${(CX + w).toFixed(1)},${y}`);
  }
  const w1 = halfWidth(p, y1);
  left.push(`${(CX - w1).toFixed(1)},${y1}`);
  right.push(`${(CX + w1).toFixed(1)},${y1}`);
  return 'M' + left.join(' L') + ' L' + right.reverse().join(' L') + ' Z';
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

export default function BodyFigure({ sex = 'm', latest, onPick, active }) {
  const p = P[sex] || P.m;
  const has = (key) => ZONES.find((z) => z.key === key).cols.some((c) => latest[c]);
  const z = (key) => ({
    className: 'bz' + (has(key) ? ' has' : '') + (active === key ? ' sel' : ''),
    role: 'button', tabIndex: 0, 'aria-label': ZONES.find((x) => x.key === key).label,
    onClick: () => onPick(key),
    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(key); } },
  });
  const cap = (x1, y1, x2, y2, w) => (
    <>
      <line className="bz-edge" x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={w + 3} strokeLinecap="round" />
      <line className="bz-in" x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={w} strokeLinecap="round" />
    </>
  );
  const sides = [-1, 1];
  const A = (s, dx) => CX + s * dx;

  // etiquetas: [zona, coluna, y, âncora x, âncora y]
  const chips = [
    ['neck', 'L', 60, CX - 8, 66],
    ['arm', 'L', 128, A(-1, p.sw + 6), 128],
    ['forearm', 'L', 194, A(-1, p.sw + 12), 194],
    ['thigh', 'L', 300, CX - 22, 300],
    ['shoulders', 'R', 86, A(1, p.sw), 92],
    ['chest', 'R', 118, A(1, p.chest * 0.6), 112],
    ['waist', 'R', 176, A(1, p.waist * 0.7), 176],
    ['hip', 'R', 228, A(1, p.hip * 0.7), 228],
    ['calf', 'R', 382, CX + 18, 382],
  ];

  return (
    <svg className="body-fig" viewBox="0 0 340 456" role="group" aria-label="Boneco com as medidas do corpo">
      {/* cabeça, mãos e pés: só desenho */}
      <g className="bz-static">
        {p.hair && <ellipse className="bz-hair" cx={CX} cy={30} rx={22} ry={25} />}
        {p.hair && <circle className="bz-hair" cx={CX + 4} cy={9} r={7} />}
        <ellipse cx={CX} cy={36} rx={18} ry={22} />
        {sides.map((s) => <ellipse key={'h' + s} cx={A(s, p.sw + 15)} cy={238} rx={6.5} ry={10} />)}
        {sides.map((s) => <ellipse key={'f' + s} cx={A(s, 20)} cy={432} rx={11} ry={6} />)}
      </g>

      <g {...z('neck')}>{cap(CX, 60, CX, 78, 15)}</g>

      <g {...z('chest')}><path className="bz-path" d={band(p, 84, 142)} /></g>
      <g {...z('waist')}><path className="bz-path" d={band(p, 145, 203)} /></g>
      <g {...z('hip')}><path className="bz-path" d={band(p, 206, 256)} /></g>

      <g {...z('shoulders')}>
        {sides.map((s) => <circle key={s} className="bz-path" cx={A(s, p.sw - 1)} cy={93} r={p.shoulder} />)}
      </g>
      <g {...z('arm')}>{sides.map((s) => <g key={s}>{cap(A(s, p.sw + 4), 106, A(s, p.sw + 10), 158, p.arm)}</g>)}</g>
      <g {...z('forearm')}>{sides.map((s) => <g key={s}>{cap(A(s, p.sw + 11), 168, A(s, p.sw + 15), 222, p.fore)}</g>)}</g>
      <g {...z('thigh')}>{sides.map((s) => <g key={s}>{cap(A(s, p.hip * 0.5), 266, A(s, 16), 338, p.thigh)}</g>)}</g>
      <g {...z('calf')}>{sides.map((s) => <g key={s}>{cap(A(s, 17), 348, A(s, 19), 416, p.calf)}</g>)}</g>

      {chips.map(([key, side, y, ax, ay]) => {
        const zone = ZONES.find((x) => x.key === key);
        const text = chipText(zone, latest);
        const left = side === 'L';
        const x = left ? 6 : 334;
        const edge = left ? 82 : 258;
        return (
          <g key={key} className={'bz-chip' + (text ? ' has' : '')} onClick={() => onPick(key)} role="button" tabIndex={0} aria-label={zone.label}
             onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(key); } }}>
            <line className="bz-lead" x1={edge} y1={y} x2={ax} y2={ay} />
            <circle className="bz-dot" cx={ax} cy={ay} r={2.6} />
            <rect x={left ? x - 2 : x - 78} y={y - 17} width={80} height={34} rx={8} fill="transparent" />
            <text className="bz-lab" x={x} y={y - 4} textAnchor={left ? 'start' : 'end'}>{zone.short}</text>
            <text className="bz-val" x={x} y={y + 11} textAnchor={left ? 'start' : 'end'}>{text ? text + ' cm' : '+ medir'}</text>
          </g>
        );
      })}
    </svg>
  );
}
