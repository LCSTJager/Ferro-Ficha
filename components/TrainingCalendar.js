'use client';
import { useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import { calcSessionVolume } from '@/lib/utils';
import { fmtVolume } from '@/lib/profile';

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']; // semana começa na segunda

// Calendário de frequência: cada semana é uma "pílula"; dias treinados ganham um check
// e dias seguidos se juntam numa pílula só. Toque num dia para ver o que foi feito.
export default function TrainingCalendar({ sessions }) {
  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(null);

  const byDay = useMemo(() => {
    const map = new Map();
    sessions.forEach((s) => {
      const k = dayKey(new Date(s.start_time));
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(s);
    });
    return map;
  }, [sessions]);

  const firstSession = useMemo(() => (sessions.length ? new Date(sessions[0].start_time) : now), [sessions]);
  const canPrev = cursor.y * 12 + cursor.m > firstSession.getFullYear() * 12 + firstSession.getMonth();
  const canNext = cursor.y * 12 + cursor.m < now.getFullYear() * 12 + now.getMonth();

  function shift(delta) {
    setSelected(null);
    setCursor(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }

  const { weeks, monthSessions, monthDays } = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const offset = (first.getDay() + 6) % 7;
    const total = new Date(cursor.y, cursor.m + 1, 0).getDate();
    const rows = Math.ceil((offset + total) / 7);
    const out = [];
    for (let r = 0; r < rows; r++) {
      out.push(Array.from({ length: 7 }, (_, c) => new Date(cursor.y, cursor.m, 1 - offset + r * 7 + c)));
    }
    let count = 0, days = 0;
    for (let d = 1; d <= total; d++) {
      const list = byDay.get(dayKey(new Date(cursor.y, cursor.m, d)));
      if (list) { count += list.length; days += 1; }
    }
    return { weeks: out, monthSessions: count, monthDays: days };
  }, [cursor, byDay]);

  const title = new Date(cursor.y, cursor.m, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const todayKey = dayKey(now);
  const selectedList = selected ? byDay.get(selected) : null;

  return (
    <div className="cal">
      <div className="cal-nav">
        <button className="icon-btn" onClick={() => shift(-1)} disabled={!canPrev} aria-label="Mês anterior"><Icon name="back" size={18} /></button>
        <strong>{title.charAt(0).toUpperCase() + title.slice(1)}</strong>
        <button className="icon-btn" onClick={() => shift(1)} disabled={!canNext} aria-label="Próximo mês" style={{ transform: 'scaleX(-1)' }}><Icon name="back" size={18} /></button>
      </div>

      <div className="cal-summary">
        <div><div className="n">{monthSessions}</div><div className="l">{monthSessions === 1 ? 'treino' : 'treinos'}</div></div>
        <div><div className="n">{monthDays}</div><div className="l">{monthDays === 1 ? 'dia treinado' : 'dias treinados'}</div></div>
      </div>

      <div className="cal-weekdays">{WEEKDAYS.map((w) => <span key={w}>{w}</span>)}</div>

      {weeks.map((week, wi) => {
        const trained = week.map((d) => byDay.has(dayKey(d)));
        const runs = [];
        for (let i = 0; i < 7; i++) {
          if (!trained[i]) continue;
          let j = i;
          while (j + 1 < 7 && trained[j + 1]) j++;
          if (j > i) runs.push({ start: i, len: j - i + 1 });
          i = j;
        }
        const inRun = (i) => runs.some((r) => i >= r.start && i < r.start + r.len);
        return (
          <div className="cal-week" key={wi}>
            {runs.map((r) => <span key={r.start} className="cal-run" style={{ gridColumn: `${r.start + 1} / span ${r.len}` }} />)}
            {week.map((d, i) => {
              const k = dayKey(d);
              const list = byDay.get(k);
              const outside = d.getMonth() !== cursor.m;
              const cls = ['cal-day', list ? 'on' : '', list && inRun(i) ? 'joined' : '', outside ? 'out' : '', k === todayKey ? 'today' : '', selected === k ? 'sel' : ''].filter(Boolean).join(' ');
              return (
                <button
                  key={k}
                  className={cls}
                  style={{ gridColumn: i + 1 }}
                  disabled={!list}
                  onClick={() => setSelected(selected === k ? null : k)}
                  aria-label={d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }) + (list ? ', ' + list.length + (list.length === 1 ? ' treino' : ' treinos') : '')}
                >
                  {list ? <Icon name="check" size={16} /> : d.getDate()}
                  {list && list.length > 1 && <span className="cal-count">{list.length}</span>}
                </button>
              );
            })}
          </div>
        );
      })}

      {selectedList && (
        <div className="cal-detail">
          <div className="faint" style={{ marginBottom: 6 }}>
            {new Date(selected + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
          {selectedList.map((s) => (
            <div className="cal-session" key={s.id}>
              <strong>{s.workout_name}</strong>
              <span className="faint">{Math.max(1, Math.round((s.duration_sec || 0) / 60))} min · {fmtVolume(s.total_volume ?? calcSessionVolume(s.exercises))}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
