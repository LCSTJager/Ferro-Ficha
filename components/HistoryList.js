'use client';
import { useEffect, useState } from 'react';
import { peek, put } from '@/lib/cache';
import { SkeletonRows } from '@/components/Skeleton';
import Icon from '@/components/Icon';
import Biset from '@/components/Biset';
import { exerciseLine } from '@/lib/cardio';
import { groupBlocks } from '@/lib/biset';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import SessionComments from '@/components/SessionComments';
import { toast } from '@/lib/toast';
import { takePendingSession } from '@/lib/nav';
import { confirmDialog } from '@/lib/confirm';
import { fmtDate, fmtDateTime, fmtDuration, calcSessionVolume } from '@/lib/utils';

export default function HistoryList() {
  const supabase = createClient();
  const cached = peek('history');
  const [sessions, setSessions] = useState(cached?.sessions || []);
  const [gyms, setGyms] = useState(cached?.gyms || []);
  const [workouts, setWorkouts] = useState(cached?.workouts || []);
  const [loading, setLoading] = useState(!cached);
  const [filters, setFilters] = useState({ date: '', gymId: '', workoutId: '' });
  const [detail, setDetail] = useState(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [pendingId] = useState(() => takePendingSession()); // veio do Início: abre direto o treino tocado

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!pendingId || detail) return;
    const s = sessions.find((x) => x.id === pendingId);
    if (s) setDetail(s);
  }, [sessions, pendingId]);

  async function load() {
    if (!peek('history')) setLoading(true);
    const [{ data: s }, { data: g }, { data: w }] = await Promise.all([
      supabase.from('sessions').select('*').order('start_time', { ascending: false }),
      supabase.from('gyms').select('id,name'),
      supabase.from('workouts').select('id,name'),
    ]);
    setSessions(s || []);
    setGyms(g || []);
    setWorkouts(w || []);
    put('history', { sessions: s || [], gyms: g || [], workouts: w || [] });
    setLoading(false);
  }

  async function remove(id) {
    if (!(await confirmDialog({ title: 'Excluir sessão?', message: 'Some do histórico e das estatísticas. Sem volta.', confirmLabel: 'Excluir' }))) return;
    const { error } = await supabase.from('sessions').delete().eq('id', id);
    if (error) { toast('Erro ao excluir.', 'error'); return; }
    setDetail(null);
    toast('Sessão excluída.');
    load();
  }

  const activeFilters = [filters.date, filters.gymId, filters.workoutId].filter(Boolean).length;
  const filtered = sessions.filter((s) => {
    if (filters.date && s.start_time.slice(0, 10) !== filters.date) return false;
    if (filters.gymId && s.gym_id !== filters.gymId) return false;
    if (filters.workoutId && s.workout_id !== filters.workoutId) return false;
    return true;
  });

  return (
    <div>
      <div className="section-title">
        <h2>Seus treinos</h2>
        <button className={'icon-btn filter-btn' + (activeFilters ? ' on' : '')} onClick={() => setFilterOpen(true)} aria-label="Filtros">
          <Icon name="filter" size={18} />{activeFilters ? <span className="filter-dot">{activeFilters}</span> : null}
        </button>
      </div>

      {loading ? (
        <SkeletonRows rows={5} />
      ) : !filtered.length ? (
        <div className="empty"><div className="big"><Icon name="clock" size={38} /></div>Nenhuma sessão encontrada.</div>
      ) : (
        <div className="grid" style={{ gap: 8 }}>
          {filtered.map((s) => {
            const gym = gyms.find((g) => g.id === s.gym_id);
            return (
              <div key={s.id} className="list-item" style={{ cursor: 'pointer' }} onClick={() => setDetail(s)}>
                <div className="main">
                  <h3>{s.workout_name}</h3>
                  <div className="faint">{fmtDateTime(s.start_time)} · {fmtDuration(s.duration_sec)} {gym ? '· ' + gym.name : ''}</div>
                </div>
                {s.overall_rating ? <span className="tag"><Icon name="star" size={11} fill /> {s.overall_rating}</span> : null}
              </div>
            );
          })}
        </div>
      )}

      {filterOpen && (
        <Modal onClose={() => setFilterOpen(false)}>
          <div className="modal-head"><h2>Filtros</h2><button className="icon-btn" onClick={() => setFilterOpen(false)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="filter-form">
            <label><span>Dia</span>
              <input type="date" value={filters.date} onChange={(e) => setFilters({ ...filters, date: e.target.value })} />
            </label>
            <label><span>Academia</span>
              <select value={filters.gymId} onChange={(e) => setFilters({ ...filters, gymId: e.target.value })}>
                <option value="">Todas</option>
                {gyms.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
            <label><span>Ficha</span>
              <select value={filters.workoutId} onChange={(e) => setFilters({ ...filters, workoutId: e.target.value })}>
                <option value="">Todas</option>
                {workouts.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </label>
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn" style={{ flex: 1 }} disabled={!activeFilters} onClick={() => setFilters({ date: '', gymId: '', workoutId: '' })}>Limpar</button>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setFilterOpen(false)}>Ver {filtered.length}</button>
          </div>
        </Modal>
      )}

      {detail && (
        <Modal onClose={() => setDetail(null)}>
          <div className="modal-head"><h2>{detail.workout_name}</h2><button className="icon-btn" onClick={() => setDetail(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="faint" style={{ marginBottom: 10 }}>
            {fmtDateTime(detail.start_time)} até {fmtDateTime(detail.end_time)} · duração {fmtDuration(detail.duration_sec)}<br />
            {gyms.find((g) => g.id === detail.gym_id) ? 'Academia: ' + gyms.find((g) => g.id === detail.gym_id).name : ''}<br />
            {detail.overall_rating ? 'Nota: ' + detail.overall_rating + '/10 · ' : ''}{detail.energy_level ? 'Energia: ' + detail.energy_level + '/10' : ''}<br />
            Volume total: <strong>{(detail.total_volume ?? calcSessionVolume(detail.exercises)).toLocaleString('pt-BR')} kg</strong>
          </div>
          {detail.feeling ? <div className="faint" style={{ marginBottom: 8 }}>{detail.feeling}</div> : null}
          {detail.notes ? <div className="faint" style={{ marginBottom: 12 }}>{detail.notes}</div> : null}
          {groupBlocks(detail.exercises).map((blk) => {
            const rows = blk.idxs.map((i) => { const ex = detail.exercises[i]; return (
            <div className="ex-row" key={i}>
              <strong>{ex.name}</strong> <span className="faint">({ex.muscleGroup})</span>
              <div className="meta">{exerciseLine(ex)}</div>
            </div>
            ); });
            return blk.idxs.length > 1 ? <Biset key={blk.key}>{rows}</Biset> : rows;
          })}
          <SessionComments sessionId={detail.id} isOwner />
          <button className="btn btn-danger btn-block" style={{ marginTop: 16 }} onClick={() => remove(detail.id)}>Excluir sessão</button>
        </Modal>
      )}
    </div>
  );
}
