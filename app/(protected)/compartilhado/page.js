'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Icon from '@/components/Icon';
import Biset from '@/components/Biset';
import { groupBlocks } from '@/lib/biset';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';
import { plannedSummary } from '@/lib/utils';
import { normalizeReceived } from '@/lib/share';

function SharedWorkout() {
  const supabase = createClient();
  const router = useRouter();
  const code = (useSearchParams().get('c') || '').trim();
  const [state, setState] = useState('loading'); // loading | ok | missing | error
  const [workout, setWorkout] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!code) { setState('missing'); return; }
      const { data, error } = await supabase.rpc('get_shared_workout', { p_code: code });
      if (!alive) return;
      if (error) { setErrMsg(error.message); setState('error'); return; }
      const row = Array.isArray(data) ? data[0] : data;
      const clean = row ? normalizeReceived(row) : null;
      if (!clean) { setState('missing'); return; }
      setWorkout(clean);
      setState('ok');
    })();
    return () => { alive = false; };
  }, [code]);

  async function addToMine() {
    setSaving(true);
    const { error } = await supabase.from('workouts').insert(workout);
    setSaving(false);
    if (error) { toast('Erro ao adicionar a ficha: ' + error.message, 'error'); return; }
    toast('Ficha adicionada às suas fichas.', 'success');
    router.push('/workouts');
  }

  if (state === 'loading') return <div className="empty">Carregando ficha...</div>;

  if (state === 'error') {
    return (
      <div className="empty">
        Não consegui abrir essa ficha: {errMsg}
        <div style={{ marginTop: 14 }}><button className="btn" onClick={() => router.push('/workouts')}>Voltar para treinos</button></div>
      </div>
    );
  }

  if (state === 'missing') {
    return (
      <div className="empty">
        <div className="big"><Icon name="clipboard" size={38} /></div>
        Link inválido ou desativado. Peça para quem compartilhou gerar um novo.
        <div style={{ marginTop: 14 }}><button className="btn" onClick={() => router.push('/workouts')}>Voltar para treinos</button></div>
      </div>
    );
  }

  return (
    <div>
      <div className="section-title"><h2>Ficha compartilhada</h2></div>
      <div className="card" style={{ marginBottom: 14 }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 24 }}>{workout.name}</h3>
        <div className="faint">{workout.category} · {workout.exercises.length} exercícios{workout.description ? ' · ' + workout.description : ''}</div>
      </div>

      <div className="grid" style={{ gap: 8, marginBottom: 16 }}>
        {groupBlocks(workout.exercises).map((blk) => {
          const items = blk.idxs.map((i) => workout.exercises[i]).map((e) => (
            <div key={e.id} className="list-item">
              <div className="main">
                <h3>{e.name}</h3>
                <div className="faint">{e.muscleGroup} · {plannedSummary(e.plannedSets)}</div>
                {e.notes ? <div className="faint">{e.notes}</div> : null}
              </div>
            </div>
          ));
          return blk.idxs.length > 1 ? <Biset key={blk.key}><div className="grid" style={{ gap: 8 }}>{items}</div></Biset> : items;
        })}
      </div>

      <div className="grid" style={{ gap: 8 }}>
        <button className="btn btn-primary btn-block" disabled={saving} onClick={addToMine}>{saving ? 'Adicionando...' : 'Adicionar às minhas fichas'}</button>
        <button className="btn btn-ghost btn-block" onClick={() => router.push('/workouts')}>Agora não</button>
      </div>
    </div>
  );
}

export default function SharedWorkoutPage() {
  return (
    <Suspense fallback={<div className="empty">Carregando ficha...</div>}>
      <SharedWorkout />
    </Suspense>
  );
}
