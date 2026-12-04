'use client';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import { describeVolume } from '@/lib/achievements';
import { fmtDuration } from '@/lib/utils';
import Digits from '@/components/Digits';

const fmtKg = (v) => (Math.round(v * 10) / 10).toLocaleString('pt-BR') + ' kg';

// Card de conquista exibido depois de finalizar o treino.
export default function CelebrationCard({ data, onClose }) {
  const { text } = useMemo(() => describeVolume(data.volume), [data.volume]);
  const [shown, setShown] = useState(0);
  const hasVolume = data.volume > 0;
  const cardioMin = data.cardioMin || 0;

  // contagem subindo até o volume (sem animação se a pessoa pediu menos movimento)
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setShown(data.volume); return; }
    const start = performance.now();
    let raf;
    const step = (now) => {
      const t = Math.min(1, (now - start) / 1100);
      setShown(t < 1 ? Math.round(data.volume * (1 - Math.pow(1 - t, 3))) : data.volume);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [data.volume]);

  return (
    <div className="modal-backdrop confirm-backdrop" role="dialog" aria-modal="true" aria-label="Treino concluído">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.12}s`, background: i % 3 === 0 ? 'var(--accent)' : i % 3 === 1 ? 'var(--accent2)' : 'var(--success)' }} />)}
      </div>
      <div className="modal confirm-box celebrate">
        <div className="trophy"><Icon name="trophy" size={34} /></div>
        <div className="faint" style={{ fontSize: 12, letterSpacing: '.1em', textTransform: 'uppercase' }}>Treino concluído</div>
        {hasVolume ? (
          <>
            <div className="big-number"><Digits value={fmtKg(shown)} reserve={fmtKg(data.volume)} /></div>
            <p>{text}{cardioMin > 0 ? '\n\nE completou ' + cardioMin + ' ' + (cardioMin === 1 ? 'minuto' : 'minutos') + ' de cardio.' : ''}</p>
          </>
        ) : (
          <>
            <div className="big-number"><Digits value={cardioMin + ' min'} /></div>
            <p>de cardio</p>
          </>
        )}

        <div className="mini-stats" style={{ marginBottom: data.records.length ? 12 : 18, ...(hasVolume ? {} : { gridTemplateColumns: 'repeat(2,1fr)' }) }}>
          <div><div className="n"><Digits value={fmtDuration(data.durationSec)} /></div><div className="l">Duração</div></div>
          {hasVolume && <div><div className="n">{data.sets}</div><div className="l">Séries</div></div>}
          <div><div className="n">{data.exercises}</div><div className="l">Exercícios</div></div>
        </div>

        {data.records.length > 0 && (
          <div style={{ textAlign: 'left', marginBottom: 18 }}>
            <div className="faint" style={{ fontSize: 12, marginBottom: 6, textAlign: 'center' }}>Novo recorde</div>
            {data.records.map((r) => (
              <div className="pr-row" key={r.name}>
                <Icon name="trophy" size={16} />
                <span>{r.name}</span>
                <span className="kg">{fmtKg(r.kg)} <span className="faint" style={{ fontWeight: 400, fontSize: 11 }}>(antes {fmtKg(r.prev)})</span></span>
              </div>
            ))}
          </div>
        )}

        <button className="btn btn-primary btn-block" autoFocus onClick={onClose}>Continuar</button>
      </div>
    </div>
  );
}
