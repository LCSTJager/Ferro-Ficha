'use client';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import { SkeletonStats, SkeletonChart } from '@/components/Skeleton';
import { createClient } from '@/lib/supabase/client';
import ChartCanvas from '@/components/ChartCanvas';
import { drawBarChart, drawLineChart } from '@/lib/charts';
import ChartBuilderModal from '@/components/ChartBuilderModal';
import TrainingCalendar from '@/components/TrainingCalendar';
import HBars from '@/components/HBars';
import MoreMenu from '@/components/MoreMenu';
import Fab from '@/components/Fab';
import { toast } from '@/lib/toast';
import { peek, put } from '@/lib/cache';
import { fmtVolume } from '@/lib/profile';
import { confirmDialog } from '@/lib/confirm';
import { computeChart, normalizeConfig, describe, METRICS } from '@/lib/chartBuilder';
import { lastNMonthKeys, monthKey, monthLabel, getCssVar, fmtDate, calcSessionVolume } from '@/lib/utils';

export default function StatsPage() {
  const supabase = createClient();
  const cached = peek('stats');
  const namesOf = (list) => [...new Set((list || []).flatMap((s) => (s.exercises || []).map((e) => e.name)))];
  const [sessions, setSessions] = useState(cached?.sessions || []);
  const [loading, setLoading] = useState(!cached);
  const [exerciseNames, setExerciseNames] = useState(cached ? namesOf(cached.sessions) : []);
  const [selectedExercise, setSelectedExercise] = useState(cached ? (namesOf(cached.sessions)[0] || '') : '');
  const [themeTick, setThemeTick] = useState(0);
  const [gyms, setGyms] = useState(cached?.gyms || []);
  const [charts, setCharts] = useState(cached?.charts || []); // [{ id, config }]
  const [builder, setBuilder] = useState(null); // null = fechado; { id?, ...config }
  const [savingChart, setSavingChart] = useState(false);
  const [hidden, setHidden] = useState([]); // gráficos padrão que o usuário tirou
  const hideKey = 'ferroficha_hidden_charts';
  useEffect(() => { try { setHidden(JSON.parse(localStorage.getItem(hideKey) || '[]')); } catch { /* ignora */ } }, []);
  const [order, setOrder] = useState([]); // ordem escolhida (ids de cards)
  const orderKey = 'ferroficha_chart_order';
  useEffect(() => { try { setOrder(JSON.parse(localStorage.getItem(orderKey) || '[]')); } catch { /* ignora */ } }, []);
  function move(ids, id, dir) {
    const i = ids.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    try { localStorage.setItem(orderKey, JSON.stringify(next)); } catch { /* ignora */ }
  }
  function saveHidden(list) { setHidden(list); try { localStorage.setItem(hideKey, JSON.stringify(list)); } catch { /* ignora */ } }
  function hideDefault(id) {
    saveHidden([...hidden, id]);
    toast('Gráfico removido.', '', { label: 'Desfazer', onClick: () => saveHidden((JSON.parse(localStorage.getItem(hideKey) || '[]')).filter((x) => x !== id)) });
  }

  useEffect(() => {
    load();
    // observa troca de tema pra redesenhar os gráficos com as cores certas
    const observer = new MutationObserver(() => setThemeTick((t) => t + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  async function load() {
    if (!peek('stats')) setLoading(true);
    const [{ data }, { data: g }, { data: c, error: cErr }] = await Promise.all([
      supabase.from('sessions').select('*').order('start_time', { ascending: true }),
      supabase.from('gyms').select('id,name'),
      supabase.from('user_charts').select('id,config').order('created_at', { ascending: true }),
    ]);
    if (cErr) toast('Não consegui carregar seus gráficos: ' + cErr.message, 'error');
    setGyms(g || []);
    setCharts(c || []);
    const list = data || [];
    setSessions(list);
    const names = namesOf(list);
    setExerciseNames(names);
    setSelectedExercise((cur) => (cur && names.includes(cur) ? cur : names[0] || cur)); // a escolha do usuário sobrevive à atualização
    if (!cErr) put('stats', { sessions: list, gyms: g || [], charts: c || [] });
    setLoading(false);
  }

  const accent = getCssVar('--accent');
  const accent2 = getCssVar('--accent2');
  const success = getCssVar('--success');
  const faint = getCssVar('--text-faint');
  const text = getCssVar('--text');

  const muscleData = useMemo(() => {
    const counts = {};
    sessions.forEach((s) => (s.exercises || []).forEach((ex) => { counts[ex.muscleGroup] = (counts[ex.muscleGroup] || 0) + 1; }));
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
    return { labels: entries.map((e) => e[0]), values: entries.map((e) => e[1]) };
  }, [sessions]);

  const volumeData = useMemo(() => {
    const keys = lastNMonthKeys(6);
    const vol = keys.map((k) =>
      sessions.filter((s) => monthKey(s.start_time) === k).reduce((sum, s) => sum + (s.total_volume ?? calcSessionVolume(s.exercises)), 0)
    );
    return { labels: keys.map(monthLabel), values: vol };
  }, [sessions]);

  const loadData = useMemo(() => {
    if (!selectedExercise) return { labels: [], values: [] };
    const points = [];
    sessions.forEach((s) => {
      const ex = (s.exercises || []).find((e) => e.name === selectedExercise);
      if (!ex) return;
      const maxLoad = Math.max(0, ...ex.sets.map((set) => parseFloat(set.weight) || 0));
      points.push({ label: fmtDate(s.start_time), value: maxLoad });
    });
    return { labels: points.map((p) => p.label), values: points.map((p) => p.value) };
  }, [sessions, selectedExercise]);

  // números-chave do topo: mês atual vs. anterior e semana corrente
  const headline = useMemo(() => {
    const now = new Date();
    const cur = monthKey(now.toISOString());
    const prevD = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prev = monthKey(prevD.toISOString());
    const vol = (s) => s.total_volume ?? calcSessionVolume(s.exercises);
    const inMonth = (k) => sessions.filter((s) => monthKey(s.start_time) === k);
    const curS = inMonth(cur), prevS = inMonth(prev);
    const monday = new Date(now); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const week = sessions.filter((s) => new Date(s.start_time) >= monday).length;
    const delta = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
    return {
      count: curS.length, countD: delta(curS.length, prevS.length),
      vol: curS.reduce((t, s) => t + vol(s), 0), volD: delta(curS.reduce((t, s) => t + vol(s), 0), prevS.reduce((t, s) => t + vol(s), 0)),
      week, total: sessions.length,
    };
  }, [sessions]);
  const deltaText = (d) => (d == null ? 'novo no mês' : (d >= 0 ? '↑ ' : '↓ ') + Math.abs(d) + '% vs mês ant.');

  const muscles = useMemo(() => [...new Set(sessions.flatMap((s) => (s.exercises || []).map((e) => e.muscleGroup).filter(Boolean)))].sort(), [sessions]);

  async function saveChart(config) {
    setSavingChart(true);
    const id = builder?.id;
    const payload = { config: normalizeConfig(config) };
    const { data, error } = id
      ? await supabase.from('user_charts').update(payload).eq('id', id).select('id,config').single()
      : await supabase.from('user_charts').insert(payload).select('id,config').single();
    setSavingChart(false);
    if (error || !data) { toast('Erro ao salvar o gráfico: ' + (error?.message || 'tente de novo.'), 'error'); return; }
    setCharts((prev) => (id ? prev.map((x) => (x.id === id ? data : x)) : [...prev, data]));
    setBuilder(null);
    toast('Gráfico salvo.', 'success');
  }

  // cards visíveis na ordem escolhida (o que não tem posição salva vai para o fim)
  const cardIds = (() => {
    const base = [...['muscle', 'volume', 'load'].filter((d) => !hidden.includes(d)), ...charts.map((c) => 'c:' + c.id)];
    const rank = (id) => { const i = order.indexOf(id); return i < 0 ? 1e6 + base.indexOf(id) : i; };
    return [...base].sort((a, b) => rank(a) - rank(b));
  })();

  async function removeChart(c) {
    const { error } = await supabase.from('user_charts').delete().eq('id', c.id);
    if (error) { toast('Erro ao excluir: ' + error.message, 'error'); return; }
    setCharts((prev) => prev.filter((x) => x.id !== c.id));
    toast('Gráfico excluído.', '', {
      label: 'Desfazer',
      onClick: async () => {
        const { error: e2 } = await supabase.from('user_charts').insert(c);
        if (e2) { toast('Não deu para desfazer: ' + e2.message, 'error'); return; }
        setCharts((prev) => [...prev, c]);
      },
    });
  }

  if (loading) return <div><div className="section-title"><h2>Estatísticas</h2></div><SkeletonStats count={3} /><div style={{ height: 14 }} /><SkeletonChart /></div>;
  if (!sessions.length) {
    return (
      <div>
        <div className="section-title"><h2>Estatísticas</h2></div>
        <div className="empty"><div className="big"><Icon name="chart" size={38} /></div>Treine um pouco e as estatísticas aparecem aqui.</div>
      </div>
    );
  }

  return (
    <div>
      <div className="section-title">
        <h2>Estatísticas</h2>
        <MoreMenu items={[{ label: 'Restaurar gráficos padrão', icon: 'undo', disabled: !hidden.length, onClick: () => saveHidden([]) }]} />
      </div>
      <div className="headline">
        <div className="hl-main"><div className="hl-n">{headline.count}</div><div className="hl-l">Treinos no mês</div><div className="hl-d">{deltaText(headline.countD)}</div></div>
        <div className="hl-main"><div className="hl-n">{fmtVolume(headline.vol)}</div><div className="hl-l">Volume no mês</div><div className="hl-d">{deltaText(headline.volD)}</div></div>
        <div className="hl-main"><div className="hl-n">{headline.total}</div><div className="hl-l">Total de treinos</div><div className="hl-d">{headline.week} nesta semana</div></div>
      </div>
      <div className="card chart-card" style={{ marginBottom: 14 }}>
        <h3>Dias treinados</h3>
        <TrainingCalendar sessions={sessions} />
      </div>

      <div className="grid grid-2">
        {cardIds.map((id, pos) => {
          const menu = (extra, onDelete) => (
            <MoreMenu items={[
              ...extra,
              { label: 'Mover para cima', icon: 'up', disabled: pos === 0, onClick: () => move(cardIds, id, -1) },
              { label: 'Mover para baixo', icon: 'down', disabled: pos === cardIds.length - 1, onClick: () => move(cardIds, id, 1) },
              { label: 'Excluir', icon: 'trash', danger: true, onClick: onDelete },
            ]} />
          );
          if (id === 'muscle') return (
            <div className="card chart-card" key={id}>
              <div className="row between" style={{ marginBottom: 10 }}>
                <h3 style={{ margin: 0 }}>Frequência por grupo muscular</h3>
                {menu([], () => hideDefault('muscle'))}
              </div>
              <HBars items={muscleData.labels.map((label, i) => ({ label, value: muscleData.values[i] }))} />
            </div>
          );
          if (id === 'volume') return (
            <div className="card chart-card" key={id}>
              <div className="row between" style={{ marginBottom: 10 }}>
                <h3 style={{ margin: 0 }}>Volume por mês (kg × reps)</h3>
                {menu([], () => hideDefault('volume'))}
              </div>
              <ChartCanvas height={160} deps={[themeTick, JSON.stringify(volumeData)]} draw={(ctx, w, h, hi) => drawLineChart(ctx, w, h, volumeData.labels, volumeData.values, success, faint, text, { hi, unit: 'kg' })} />
            </div>
          );
          if (id === 'load') return (
            <div className="card chart-card" key={id}>
              <div className="row between" style={{ marginBottom: 10, gap: 8 }}>
                <select style={{ width: 0, minWidth: 0, flex: '1 1 0' }} value={selectedExercise} onChange={(e) => setSelectedExercise(e.target.value)} aria-label="Exercício">
                  {exerciseNames.map((n) => <option key={n}>{n}</option>)}
                </select>
                {menu([], () => hideDefault('load'))}
              </div>
              <h3 style={{ margin: '0 0 6px' }}>Evolução de carga</h3>
              <ChartCanvas height={180} deps={[themeTick, JSON.stringify(loadData)]} draw={(ctx, w, h, hi) => drawLineChart(ctx, w, h, loadData.labels, loadData.values, accent, faint, text, { hi, unit: 'kg' })} />
            </div>
          );
          const c = charts.find((x) => 'c:' + x.id === id);
          if (!c) return null;
          const cfg = normalizeConfig(c.config);
          const data = computeChart(cfg, sessions, gyms);
          const color = cfg.color === 'accent' ? accent : cfg.color === 'accent2' ? accent2 : success;
          return (
            <div className="card chart-card" key={id}>
              <div className="row between" style={{ marginBottom: 2 }}>
                <h3 style={{ margin: 0 }}>{cfg.title}</h3>
                {menu([{ label: 'Editar', icon: 'edit', onClick: () => setBuilder({ id: c.id, ...cfg }) }], () => removeChart(c))}
              </div>
              <div className="faint" style={{ fontSize: 13, marginBottom: 8 }}>{describe(cfg)}</div>
              <ChartCanvas
                height={170}
                deps={[themeTick, JSON.stringify(data), cfg.type, cfg.color]}
                draw={(ctx, w, h, hi) => (cfg.type === 'line'
                  ? drawLineChart(ctx, w, h, data.labels, data.values, color, faint, text, { hi, unit: METRICS[cfg.metric]?.unit })
                  : drawBarChart(ctx, w, h, data.labels, data.values, color, faint, text, { hi, unit: METRICS[cfg.metric]?.unit }))}
              />
            </div>
          );
        })}
      </div>
      {hidden.length >= 3 && !charts.length && <div className="empty">Nenhum gráfico por aqui. Que tal criar o seu?</div>}
      <div className="fab-space" />
      <Fab label="Novo gráfico" onClick={() => setBuilder({})} />

      {builder && (
        <ChartBuilderModal
          initial={builder}
          sessions={sessions}
          gyms={gyms}
          muscles={muscles}
          exercises={exerciseNames}
          saving={savingChart}
          onSave={saveChart}
          onClose={() => setBuilder(null)}
        />
      )}
    </div>
  );
}
