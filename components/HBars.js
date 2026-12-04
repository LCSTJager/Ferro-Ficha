// Barras horizontais em HTML/CSS (nítidas em qualquer tela, animam ao entrar).
// items: [{ label, value }]
export default function HBars({ items, color = 'var(--accent2)', unit = '' }) {
  if (!items.length) return <div className="faint" style={{ padding: '8px 0' }}>Sem dados ainda.</div>;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="hbars">
      {items.map((it, i) => (
        <div className="hbar" key={it.label}>
          <span className="hbar-label" title={it.label}>{it.label}</span>
          <span className="hbar-track">
            <span className="hbar-fill" style={{ width: (it.value / max) * 100 + '%', background: color, animationDelay: i * 40 + 'ms' }} />
          </span>
          <span className="hbar-val">{it.value}{unit}</span>
        </div>
      ))}
    </div>
  );
}
