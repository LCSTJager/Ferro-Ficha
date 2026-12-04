'use client';
import { useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import ChartCanvas from '@/components/ChartCanvas';
import { drawBarChart, drawLineChart } from '@/lib/charts';
import { getCssVar } from '@/lib/utils';
import { METRICS, GROUPS, PERIODS, COLORS, normalizeConfig, groupAllowed, autoTitle, describe, computeChart } from '@/lib/chartBuilder';

export default function ChartBuilderModal({ initial, sessions, gyms, muscles, exercises, saving, onSave, onClose }) {
  const [cfg, setCfg] = useState(() => normalizeConfig(initial));

  const set = (patch) => setCfg((prev) => {
    const next = { ...prev, ...patch };
    // se a métrica não combina com o agrupamento, troca o agrupamento
    if (!groupAllowed(next.metric, next.groupBy)) next.groupBy = 'month';
    // sugere o tipo certo ao mudar o agrupamento: linha para tempo, barras para categorias
    if (patch.groupBy) next.type = GROUPS[next.groupBy].kind === 'time' ? 'line' : 'bar';
    return next;
  });

  const data = useMemo(() => computeChart(cfg, sessions, gyms), [cfg, sessions, gyms]);
  const color = getCssVar('--' + (cfg.color === 'accent' ? 'accent' : cfg.color));
  const faint = getCssVar('--text-faint');
  const text = getCssVar('--text');

  return (
    <Modal onClose={onClose}>
      <div className="modal-head"><h2>{initial?.id ? 'Editar gráfico' : 'Novo gráfico'}</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar"><Icon name="x" /></button></div>

      <div className="card" style={{ marginBottom: 14, padding: 12 }}>
        <div className="faint" style={{ fontSize: 12, marginBottom: 6 }}>Prévia · {describe(cfg)}</div>
        <ChartCanvas
          height={170}
          deps={[JSON.stringify(data), cfg.type, cfg.color]}
          draw={(ctx, w, h, hi) => (cfg.type === 'line'
            ? drawLineChart(ctx, w, h, data.labels, data.values, color, faint, text, { hi, unit: METRICS[cfg.metric]?.unit })
            : drawBarChart(ctx, w, h, data.labels, data.values, color, faint, text, { hi, unit: METRICS[cfg.metric]?.unit }))}
        />
      </div>

      <div className="field"><label>Título</label><input value={cfg.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} placeholder={autoTitle(cfg)} /></div>

      <div className="grid grid-2">
        <div className="field">
          <label>O que medir</label>
          <select value={cfg.metric} onChange={(e) => set({ metric: e.target.value })}>
            {Object.entries(METRICS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Separar por</label>
          <select value={cfg.groupBy} onChange={(e) => set({ groupBy: e.target.value })}>
            {Object.entries(GROUPS).filter(([k]) => groupAllowed(cfg.metric, k)).map(([k, g]) => <option key={k} value={k}>{g.label}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Período</label>
          <select value={cfg.period} onChange={(e) => set({ period: Number(e.target.value) })}>
            {Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Tipo</label>
          <select value={cfg.type} onChange={(e) => set({ type: e.target.value })}>
            <option value="bar">Barras</option>
            <option value="line">Linha</option>
          </select>
        </div>
        <div className="field">
          <label>Só o grupo muscular</label>
          <select value={cfg.muscle} onChange={(e) => set({ muscle: e.target.value })}>
            <option value="">Todos</option>
            {muscles.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Só o exercício</label>
          <select value={cfg.exercise} onChange={(e) => set({ exercise: e.target.value })}>
            <option value="">Todos</option>
            {exercises.map((n) => <option key={n}>{n}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Cor</label>
          <select value={cfg.color} onChange={(e) => set({ color: e.target.value })}>
            {Object.entries(COLORS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </div>

      <button className="btn btn-primary btn-block" disabled={saving} onClick={() => onSave({ ...cfg, title: cfg.title.trim() || autoTitle(cfg) })}>
        {saving ? 'Salvando...' : 'Salvar gráfico'}
      </button>
    </Modal>
  );
}
