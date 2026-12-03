// Esqueletos de carregamento: reservam o espaço do conteúdo real para a tela
// "aparecer" na hora e não dar salto quando os dados chegam.
export function Bar({ w = '100%', h = 14, r = 6, style }) {
  return <span className="sk" style={{ width: w, height: h, borderRadius: r, ...style }} />;
}

export function SkeletonRows({ rows = 4, avatar = false }) {
  return (
    <div className="grid" style={{ gap: 8 }} aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }).map((_, i) => (
        <div className="list-item sk-item" key={i}>
          {avatar && <Bar w={44} h={44} r={22} style={{ flexShrink: 0 }} />}
          <div className="main" style={{ display: 'grid', gap: 8 }}>
            <Bar w={i % 2 ? '55%' : '70%'} h={16} />
            <Bar w={i % 2 ? '35%' : '45%'} h={11} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonStats({ count = 4 }) {
  return (
    <div className="grid grid-3" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: count }).map((_, i) => (
        <div className="stat-card sk-item" key={i} style={{ display: 'grid', gap: 10 }}>
          <Bar w="50%" h={28} />
          <Bar w="70%" h={10} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonProfile() {
  return (
    <div className="card" aria-busy="true" aria-label="Carregando" style={{ display: 'grid', gap: 10, justifyItems: 'center' }}>
      <Bar w={84} h={84} r={42} />
      <Bar w={160} h={24} />
      <Bar w={90} h={12} />
      <Bar w={200} h={12} />
      <div className="mini-stats" style={{ width: '100%' }}>
        {[0, 1, 2].map((i) => <div key={i} style={{ display: 'grid', gap: 6, justifyItems: 'center' }}><Bar w={40} h={20} /><Bar w={50} h={9} /></div>)}
      </div>
    </div>
  );
}

export function SkeletonChart() {
  return (
    <div className="card" aria-busy="true" aria-label="Carregando" style={{ display: 'grid', gap: 12 }}>
      <Bar w="40%" h={18} />
      <Bar h={170} r={10} />
    </div>
  );
}

// Esqueleto genérico de página: título + lista (usado no loading.js das rotas).
export function SkeletonPage() {
  return (
    <div>
      <div className="section-title"><Bar w={150} h={28} /></div>
      <SkeletonRows rows={5} />
    </div>
  );
}
