'use client';
import { useState } from 'react';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';
import { normalizeImportedWorkouts } from '@/lib/utils';
import { cleanOldAvatars } from '@/lib/profile';
import { clearCache } from '@/lib/cache';
import { useRouter } from 'next/navigation';

export default function DataPage() {
  const supabase = createClient();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(null); // dados lidos do arquivo, aguardando confirmação
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      let data;
      try {
        data = JSON.parse(ev.target.result);
      } catch {
        toast('Arquivo JSON inválido.', 'error');
        return;
      }
      if (!data || !Array.isArray(data.workouts) || !Array.isArray(data.gyms) || !Array.isArray(data.sessions)) {
        toast('Estrutura do backup não reconhecida. Esperado: gyms, workouts, sessions.', 'error');
        return;
      }
      normalizeImportedWorkouts(data.workouts);
      setPending(data);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function importData(mode) {
    if (!pending) return;
    setBusy(true);
    try {
      const gymsRows = pending.gyms.map((g) => ({ id: g.id, name: g.name, city: g.city || null, notes: g.notes || null }));
      const workoutsRows = pending.workouts.map((w) => ({
        id: w.id, name: w.name, category: w.category, description: w.description || null, exercises: w.exercises || [],
      }));
      const sessionsRows = pending.sessions.map((s) => ({
        id: s.id,
        workout_id: s.workoutId || null,
        workout_name: s.workoutName,
        gym_id: s.gymId || null,
        start_time: s.startTime,
        end_time: s.endTime,
        duration_sec: s.durationSec || 0,
        overall_rating: s.overallRating ?? null,
        energy_level: s.energyLevel ?? null,
        feeling: s.feeling || null,
        notes: s.notes || null,
        exercises: s.exercises || [],
        total_volume: s.totalVolume ?? 0,
      }));

      if (mode === 'replace') {
        if (!(await confirmDialog({ title: 'Substituir todos os dados?', message: 'Isso apaga TODAS as suas fichas, academias e sessões atuais e coloca o backup no lugar.', confirmLabel: 'Substituir tudo', typeToConfirm: 'SUBSTITUIR' }))) {
          setBusy(false);
          return;
        }
        await supabase.from('sessions').delete().not('id', 'is', null);
        await supabase.from('workouts').delete().not('id', 'is', null);
        await supabase.from('gyms').delete().not('id', 'is', null);

        if (gymsRows.length) { const { error } = await supabase.from('gyms').insert(gymsRows); if (error) throw error; }
        if (workoutsRows.length) { const { error } = await supabase.from('workouts').insert(workoutsRows); if (error) throw error; }
        if (sessionsRows.length) { const { error } = await supabase.from('sessions').insert(sessionsRows); if (error) throw error; }
      } else {
        if (gymsRows.length) { const { error } = await supabase.from('gyms').upsert(gymsRows, { onConflict: 'id' }); if (error) throw error; }
        if (workoutsRows.length) { const { error } = await supabase.from('workouts').upsert(workoutsRows, { onConflict: 'id' }); if (error) throw error; }
        if (sessionsRows.length) { const { error } = await supabase.from('sessions').upsert(sessionsRows, { onConflict: 'id' }); if (error) throw error; }
      }

      toast('Backup importado com sucesso.', 'success');
      setPending(null);
    } catch (err) {
      console.error(err);
      toast('Erro ao importar: ' + (err.message || 'tente novamente.'), 'error');
    }
    setBusy(false);
  }

  async function exportJSON() {
    setExporting(true);
    const [{ data: gyms }, { data: workouts }, { data: sessions }, { data: bodyProfile }, { data: bodyRows }] = await Promise.all([
      supabase.from('gyms').select('*'),
      supabase.from('workouts').select('*'),
      supabase.from('sessions').select('*'),
      supabase.from('body_profile').select('sex,height_cm').maybeSingle(),
      supabase.from('body_measurements').select('*').order('measured_on'),
    ]);
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 2,
      bodyProfile: bodyProfile || null,
      bodyMeasurements: (bodyRows || []).map(({ id, user_id, created_at, updated_at, ...m }) => m),
      gyms: (gyms || []).map((g) => ({ id: g.id, name: g.name, city: g.city, notes: g.notes })),
      workouts: (workouts || []).map((w) => ({ id: w.id, name: w.name, category: w.category, description: w.description, exercises: w.exercises })),
      sessions: (sessions || []).map((s) => ({
        id: s.id, workoutId: s.workout_id, workoutName: s.workout_name, gymId: s.gym_id,
        startTime: s.start_time, endTime: s.end_time, durationSec: s.duration_sec,
        overallRating: s.overall_rating, energyLevel: s.energy_level, feeling: s.feeling, notes: s.notes,
        exercises: s.exercises, totalVolume: s.total_volume,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ferro-e-ficha-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setExporting(false);
    toast('Backup exportado.', 'success');
  }

  async function deleteAccount() {
    const ok = await confirmDialog({
      title: 'Excluir minha conta?',
      message: 'Isso apaga para sempre sua conta, fichas, academias, histórico, foto, seguidores e comentários. Não dá para desfazer. Se quiser guardar algo, exporte o backup antes.',
      confirmLabel: 'Excluir tudo',
      danger: true,
      typeToConfirm: 'EXCLUIR',
    });
    if (!ok) return;
    setDeleting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (uid) await cleanOldAvatars(supabase, uid, null); // fotos primeiro: depois da conta, não há mais permissão
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw error;
      try { localStorage.clear(); } catch { /* ok */ }
      await supabase.auth.signOut();
      clearCache();
      router.push('/login');
      router.refresh();
    } catch (e) {
      setDeleting(false);
      toast('Não consegui excluir a conta: ' + (e.message || 'erro desconhecido'), 'error');
    }
  }

  return (
    <div>
      <div className="section-title"><h2>Dados</h2></div>

      <div className="card" style={{ marginBottom: 14 }}>
        <h3 style={{ marginTop: 0, fontSize: 16, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Importar do app antigo (ou de outro backup)</h3>
        <p className="faint" style={{ marginBottom: 10 }}>
          Use o arquivo JSON exportado pela versão local do Ferro & Ficha (aba Dados, opção Exportar JSON) para trazer suas fichas, academias e histórico pra cá.
        </p>
        <input type="file" accept="application/json" onChange={handleFile} />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, fontSize: 16, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Exportar backup</h3>
        <p className="faint" style={{ marginBottom: 10 }}>Baixa um JSON com tudo que está no seu banco hoje — academias, fichas e histórico.</p>
        <button className="btn" disabled={exporting} onClick={exportJSON}>{exporting ? 'Gerando...' : 'Exportar JSON'}</button>
      </div>

      <div className="card" style={{ marginTop: 14, borderColor: 'var(--danger, #e5484d)' }}>
        <h3 style={{ marginTop: 0, fontSize: 16, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Excluir minha conta</h3>
        <p className="faint" style={{ marginBottom: 10 }}>Apaga tudo e encerra seu acesso, sem volta. Exporte o backup antes se quiser guardar seus dados.</p>
        <button className="btn btn-danger" disabled={deleting} onClick={deleteAccount}>{deleting ? 'Excluindo...' : 'Excluir minha conta'}</button>
      </div>

      {pending && (
        <Modal onClose={() => !busy && setPending(null)}>
          <div className="modal-head"><h2>Importar backup</h2><button className="icon-btn" onClick={() => !busy && setPending(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <p className="faint">Encontrado: {pending.workouts.length} treinos, {pending.gyms.length} academias, {pending.sessions.length} sessões.</p>
          <p>Como deseja aplicar este backup?</p>
          <div className="grid" style={{ gap: 8 }}>
            <button className="btn" disabled={busy} onClick={() => importData('merge')}>
              {busy ? 'Importando...' : 'Mesclar com dados atuais'}
            </button>
            <button className="btn btn-danger" disabled={busy} onClick={() => importData('replace')}>
              Substituir todos os dados atuais
            </button>
            <button className="btn btn-ghost" disabled={busy} onClick={() => setPending(null)}>Cancelar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
