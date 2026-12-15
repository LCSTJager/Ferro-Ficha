'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DAYS = [2, 3, 4, 5, 7, 10, 14, 21, 30];

function Line({ icon, title, sub, on, onChange, children }) {
  return (
    <div className="pp-item">
      <div className="pp-line">
        <span className="ib-ic"><Icon name={icon} size={17} /></span>
        <span className="cfg-text"><b>{title}</b>{sub ? <span>{sub}</span> : null}</span>
        <span role="switch" aria-checked={on} aria-label={title} tabIndex={0} className={'switch' + (on ? ' on' : '')}
          onClick={() => onChange(!on)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onChange(!on); } }}><i /></span>
      </div>
      {on && children ? <div className="pp-extra">{children}</div> : null}
    </div>
  );
}

// Interruptores por tipo de aviso (salvos no banco, valem para todos os aparelhos).
export default function PushPrefs() {
  const [supabase] = useState(() => createClient());
  const [p, setP] = useState(null);

  useEffect(() => {
    supabase.rpc('push_prefs_get').then(({ data }) => setP(data || null));
  }, []);

  async function set(patch) {
    const prev = p;
    setP({ ...p, ...patch });
    const { error } = await supabase.rpc('push_prefs_set', { p: patch });
    if (error) { setP(prev); toast('Não salvou. Tenta de novo.', 'error'); }
  }

  if (!p) return null;
  const hour = (key) => (
    <select value={p[key]} onChange={(e) => set({ [key]: Number(e.target.value) })} aria-label="Hora">
      {HOURS.map((h) => <option key={h} value={h}>{h}h</option>)}
    </select>
  );

  return (
    <div className="card cfg-card pp-card">
      <Line icon="clipboard" title="Fichas" sub="Recebida ou respondida" on={p.sends} onChange={(v) => set({ sends: v })} />
      <Line icon="chat" title="Comentários" on={p.comments} onChange={(v) => set({ comments: v })} />
      <Line icon="users" title="Seguidores" on={p.follows} onChange={(v) => set({ follows: v })} />
      <Line icon="dumbbell" title="Amigo treinou" on={p.friends_train} onChange={(v) => set({ friends_train: v })} />
      <Line icon="trophy" title="PR de amigo" on={p.friends_pr} onChange={(v) => set({ friends_pr: v })} />
      <Line icon="bell" title="Lembrete" sub="Quando você some" on={p.nudge} onChange={(v) => set({ nudge: v })}>
        <span>Depois de</span>
        <select value={p.nudge_days} onChange={(e) => set({ nudge_days: Number(e.target.value) })} aria-label="Dias parado">
          {(DAYS.includes(p.nudge_days) ? DAYS : [...DAYS, p.nudge_days].sort((a, b) => a - b)).map((d) => <option key={d} value={d}>{d} dias</option>)}
        </select>
        <span>às</span>{hour('nudge_hour')}
      </Line>
      <Line icon="clock" title="Hora do treino" sub="Nos seus dias de treino" on={p.daily} onChange={(v) => set({ daily: v })}>
        <span>Às</span>{hour('daily_hour')}
      </Line>
    </div>
  );
}
