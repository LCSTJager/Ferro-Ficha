'use client';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import ChartCanvas from '@/components/ChartCanvas';
import { drawBarChart, drawLineChart } from '@/lib/charts';
import { lastNMonthKeys, monthKey, monthLabel, getCssVar, fmtDate, calcSessionVolume } from '@/lib/utils';

export default function StatsPage() {
  const supabase = createClient();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exerciseNames, setExerciseNames] = useState([]);
  const [selectedExercise, setSelectedExercise] = useState('');
  const [themeTick, setThemeTick] = useState(0);

  useEffect(() => {
    load();
    // observa troca de tema pra redesenhar os gráficos com as cores certas
    const observer = new MutationObserver(() => setThemeTick((t) => t + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('sessions').select('*').order('start_time', { ascending: true });
    const list = data || [];
    setSessions(list);
    const names = [...new Set(list.flatMap((s) => (s.exercises || []).map((e) => e.name)))];
    setExerciseNames(names);
    if (names.length) setSelectedExercise(names[0]);
    setLoading(false);
  }

  const accent = getCssVar('--accent');
  const accent2 = getCssVar('--accent2');
  const success = getCssVar('--success');
  const faint = getCssVar('--text-faint');
  const text = getCssVar('--text');

  const monthsData = useMemo(() => {
    const keys = lastNMonthKeys(6);
    const counts = keys.map((k) => sessions.filter((s) => monthKey(s.start_time) === k).length);
    return { labels: keys.map(monthLabel), counts };
  }, [sessions]);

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

  if (loading) return <div className="empty">Carregando...</div>;
  if (!sessions.length) {
    return (
      <div>
        <div className="section-title"><h2>Estatísticas</h2></div>
        <div className="empty"><div className="big"><Icon name="chart" size={38} /></div>Registre alguns treinos para ver suas estatísticas.</div>
      </div>
    );
  }

  return (
    <div>
      <div className="section-title"><h2>Estatísticas</h2></div>
      <div className="grid grid-2" style={{ marginBottom: 14 }}>
        <div className="card chart-card">
          <h3>Treinos por mês</h3>
          <ChartCanvas height={160} deps={[themeTick, JSON.stringify(monthsData)]} draw={(ctx, w, h) => drawBarChart(ctx, w, h, monthsData.labels, monthsData.counts, accent, faint, text)} />
        </div>
        <div className="card chart-card">
          <h3>Frequência por grupo muscular</h3>
          <ChartCanvas height={160} deps={[themeTick, JSON.stringify(muscleData)]} draw={(ctx, w, h) => drawBarChart(ctx, w, h, muscleData.labels, muscleData.values, accent2, faint, text)} />
        </div>
      </div>
      <div className="card chart-card" style={{ marginBottom: 14 }}>
        <h3>Volume total treinado por mês (kg × reps)</h3>
        <ChartCanvas height={160} deps={[themeTick, JSON.stringify(volumeData)]} draw={(ctx, w, h) => drawLineChart(ctx, w, h, volumeData.labels, volumeData.values, success, faint)} />
      </div>
      <div className="card chart-card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Evolução de carga por exercício</h3>
          <select style={{ width: 'auto' }} value={selectedExercise} onChange={(e) => setSelectedExercise(e.target.value)}>
            {exerciseNames.map((n) => <option key={n}>{n}</option>)}
          </select>
        </div>
        <ChartCanvas height={180} deps={[themeTick, JSON.stringify(loadData)]} draw={(ctx, w, h) => drawLineChart(ctx, w, h, loadData.labels, loadData.values, accent, faint)} />
      </div>
    </div>
  );
}
