'use client';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import { SkeletonRows } from '@/components/Skeleton';
import { createClient } from '@/lib/supabase/client';
import { peek, put } from '@/lib/cache';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';

const KINDS = [
  { id: 'peso', name: 'Peso', unit: 'kg' },
  { id: 'gordura', name: 'Gordura', unit: '%' },
  { id: 'pescoco', name: 'Pescoço', unit: 'cm' },
  { id: 'ombros', name: 'Ombros', unit: 'cm' },
  { id: 'peito', name: 'Peito', unit: 'cm' },
  { id: 'cintura', name: 'Cintura', unit: 'cm' },
  { id: 'quadril', name: 'Quadril', unit: 'cm' },
  { id: 'braco', name: 'Braço', unit: 'cm' },
  { id: 'antebraco', name: 'Antebraço', unit: 'cm' },
  { id: 'coxa', name: 'Coxa', unit: 'cm' },
  { id: 'panturrilha', name: 'Panturrilha', unit: 'cm' },
];

const num = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const day = (iso) => iso.split('-').reverse().slice(0, 2).join('/');
const dayFull = (iso) => iso.split('-').reverse().join('/');

function Spark({ pts, big }) {
  if (pts.length < 2) return null;
  const W = big ? 320 : 84, H = big ? 140 : 28, P = big ? 10 : 2;
  const vals = pts.map((p) => Number(p.value));
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const t0 = new Date(pts[0].measured_on).getTime(), t1 = new Date(pts[pts.length - 1].measured_on).getTime(), ts = t1 - t0 || 1;
  const xy = pts.map((p) => [P + ((new Date(p.measured_on).getTime() - t0) / ts) * (W - 2 * P), H - P - ((Number(p.value) - lo) / span) * (H - 2 * P)]);
  const d = xy.map((c, i) => (i ? 'L' : 'M') + c[0].toFixed(1) + ' ' + c[1].toFixed(1)).join(' ');
  return (
    <svg className={big ? 'meas-chart' : 'meas-spark'} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth={big ? 2.5 : 2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {big && xy.map((c, i) => <circle key={i} cx={c[0]} cy={c[1]} r="3.5" fill="var(--accent)" />)}
    </svg>
  );
}

export default function MedidasPage() {
  const supabase = createClient();
  const cached = peek('medidas');
  const [rows, setRows] = useState(cached?.rows || []);
  const [loading, setLoading] = useState(!cached);
  const [add, setAdd] = useState(false);
  const [kind, setKind] = useState(null);
  const [date, setDate] = useState(today());
  const [vals, setVals] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    if (!peek('medidas')) setLoading(true);
    const { data, error } = await supabase.from('body_measures').select('id,measured_on,kind,value').order('measured_on', { ascending: true });
    if (error) toast('Erro ao carregar medidas.', 'error');
    else { setRows(data || []); put('medidas', { rows: data || [] }); }
    setLoading(false);
  }

  const byKind = useMemo(() => {
    const m = {};
    rows.forEach((r) => { (m[r.kind] ||= []).push(r); });
    return m;
  }, [rows]);

  function openAdd(presetKind) {
    setDate(today());
    setVals({});
    setAdd(presetKind || true);
  }

  async function save() {
    const list = Object.entries(vals)
      .map(([k, v]) => [k, parseFloat(String(v).replace(',', '.'))])
      .filter(([, v]) => Number.isFinite(v) && v > 0);
    if (!list.length) { toast('Preencha ao menos uma medida.', 'error'); return; }
    setSaving(true);
    const { error } = await supabase.from('body_measures').upsert(
      list.map(([k, v]) => ({ kind: k, value: v, measured_on: date })),
      { onConflict: 'user_id,measured_on,kind' },
    );
    setSaving(false);
    if (error) { toast('Erro ao salvar: ' + error.message, 'error'); return; }
    setAdd(false);
    toast(list.length > 1 ? 'Medidas salvas.' : 'Medida salva.');
    load();
  }

  async function remove(id) {
    if (!(await confirmDialog({ title: 'Apagar medida?', message: 'Some do gráfico. Sem volta.', confirmLabel: 'Apagar' }))) return;
    const { error } = await supabase.from('body_measures').delete().eq('id', id);
    if (error) { toast('Erro ao apagar.', 'error'); return; }
    toast('Apagada.');
    load();
  }

  const shown = KINDS.filter((k) => byKind[k.id]?.length);
  const detail = kind ? KINDS.find((k) => k.id === kind) : null;
  const detailRows = detail ? byKind[detail.id] || [] : [];

  return (
    <div>
      <div className="section-title">
        <h2>Medidas</h2>
        <button className="icon-btn" onClick={() => openAdd()} aria-label="Nova medição"><Icon name="plus" size={18} /></button>
      </div>

      {loading ? <SkeletonRows rows={4} /> : !shown.length ? (
        <div className="empty">
          <div className="big"><Icon name="ruler" size={38} /></div>
          Fita métrica no bolso?
          <div style={{ marginTop: 14 }}><button className="btn btn-primary" onClick={() => openAdd()}>Registrar medidas</button></div>
        </div>
      ) : (
        <div className="grid" style={{ gap: 8 }}>
          {shown.map((k) => {
            const list = byKind[k.id];
            const last = list[list.length - 1], prev = list[list.length - 2];
            const diff = prev ? Number(last.value) - Number(prev.value) : null;
            return (
              <div key={k.id} className="list-item meas-item" style={{ cursor: 'pointer' }} onClick={() => setKind(k.id)}>
                <div className="main">
                  <h3>{k.name}</h3>
                  <div className="faint">{day(last.measured_on)}{diff !== null && Math.abs(diff) >= 0.05 ? ` · ${diff > 0 ? '+' : '−'}${num(Math.abs(diff))}` : ''}</div>
                </div>
                <Spark pts={list.slice(-12)} />
                <div className="meas-val"><b>{num(last.value)}</b><span>{k.unit}</span></div>
              </div>
            );
          })}
        </div>
      )}

      {add && (
        <Modal onClose={() => setAdd(false)}>
          <div className="modal-head"><h2>Nova medição</h2><button className="icon-btn" onClick={() => setAdd(false)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="filter-form" style={{ marginBottom: 12 }}>
            <label><span>Dia</span><input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} /></label>
          </div>
          <div className="meas-form">
            {KINDS.map((k) => (
              <label key={k.id}><span>{k.name} · {k.unit}</span>
                <input inputMode="decimal" placeholder="—" value={vals[k.id] ?? ''} onChange={(e) => setVals({ ...vals, [k.id]: e.target.value })} />
              </label>
            ))}
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn" style={{ flex: 1 }} onClick={() => setAdd(false)}>Cancelar</button>
            <button className="btn btn-primary" style={{ flex: 1 }} disabled={saving} onClick={save}>Salvar</button>
          </div>
        </Modal>
      )}

      {detail && (
        <Modal onClose={() => setKind(null)}>
          <div className="modal-head"><h2>{detail.name}</h2><button className="icon-btn" onClick={() => setKind(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <Spark pts={detailRows} big />
          <div className="meas-hist">
            {[...detailRows].reverse().map((r) => (
              <div key={r.id} className="meas-line">
                <span>{dayFull(r.measured_on)}</span>
                <b>{num(r.value)} {detail.unit}</b>
                <button className="icon-btn" onClick={() => remove(r.id)} aria-label="Apagar"><Icon name="trash" size={16} /></button>
              </div>
            ))}
          </div>
          <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} onClick={() => { setKind(null); openAdd(); }}>Nova medição</button>
        </Modal>
      )}
    </div>
  );
}
