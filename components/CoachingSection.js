'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';

// Em Perfil: atalho do painel (se for professor) e convites/vínculo do lado do aluno.
export default function CoachingSection() {
  const supabase = createClient();
  const router = useRouter();
  const [isTeacher, setIsTeacher] = useState(false);
  const [links, setLinks] = useState([]); // vínculos em que eu sou o aluno, com o perfil do professor
  const [busy, setBusy] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    const { data: sess } = await supabase.auth.getSession(); // local, sem ida ao servidor (o middleware já valida)
    const uid = sess?.session?.user?.id;
    const [{ data: t }, { data: rows }] = await Promise.all([
      supabase.from('teacher_profiles').select('user_id').eq('user_id', uid).maybeSingle(),
      supabase.from('coaching').select('*').eq('student_id', uid),
    ]);
    setIsTeacher(!!t);
    const ids = (rows || []).map((r) => r.teacher_id);
    let profiles = {};
    if (ids.length) {
      const { data: ps } = await supabase.from('profiles').select('user_id,display_name,username,avatar_url').in('user_id', ids);
      profiles = Object.fromEntries((ps || []).map((p) => [p.user_id, p]));
    }
    setLinks((rows || []).map((r) => ({ ...r, teacher: profiles[r.teacher_id] })));
  }

  async function accept(l) {
    setBusy(true);
    const { error } = await supabase.from('coaching').update({ status: 'active', accepted_at: new Date().toISOString() }).eq('id', l.id);
    setBusy(false);
    if (error) { toast('Erro ao aceitar: ' + error.message, 'error'); return; }
    toast('Vínculo aceito.', 'success');
    load();
  }

  async function end(l, pending) {
    const name = l.teacher?.display_name || 'esse professor';
    const ok = await confirmDialog(pending
      ? { title: 'Recusar convite?', message: `${name} não terá acesso aos seus treinos.`, confirmLabel: 'Recusar' }
      : { title: 'Encerrar vínculo?', message: `${name} deixa de ver seus treinos e de enviar fichas. Fichas e comentários que já existem continuam com você.`, confirmLabel: 'Encerrar' });
    if (!ok) return;
    setBusy(true);
    const { error } = await supabase.from('coaching').delete().eq('id', l.id);
    setBusy(false);
    if (error) { toast('Erro: ' + error.message, 'error'); return; }
    load();
  }

  if (!isTeacher && !links.length) return null;

  return (
    <div style={{ marginBottom: 14 }}>
      <div className="section-title"><h2>Professor</h2></div>
      <div className="grid" style={{ gap: 8 }}>
        {isTeacher && (
          <div className="list-item" style={{ cursor: 'pointer' }} onClick={() => router.push('/professor')}>
            <div className="link-row main"><Icon name="users" /><h3 style={{ margin: 0 }}>Painel do professor</h3></div>
          </div>
        )}
        {links.map((l) => (
          <div className="card" key={l.id}>
            <div className="row" style={{ marginBottom: 8 }}>
              <Avatar url={l.teacher?.avatar_url} name={l.teacher?.display_name || '?'} size={40} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{l.teacher?.display_name || 'Professor'}</strong>
                <div className="faint" style={{ fontSize: 12 }}>{l.teacher ? '@' + l.teacher.username : ''}</div>
              </div>
              <span className="tag">{l.status === 'pending' ? 'Convite' : 'Seu professor'}</span>
            </div>
            {l.status === 'pending' ? (
              <>
                <p className="faint" style={{ fontSize: 13, margin: '0 0 10px' }}>
                  Ao aceitar, essa pessoa poderá <strong>ver seus treinos e fichas</strong>, <strong>enviar e excluir fichas</strong> e <strong>comentar nas suas sessões</strong>. Ela não altera nem apaga sessões. Você pode encerrar o vínculo quando quiser.
                </p>
                <div className="confirm-actions">
                  <button className="btn" disabled={busy} onClick={() => end(l, true)}>Recusar</button>
                  <button className="btn btn-primary" disabled={busy} onClick={() => accept(l)}>Aceitar</button>
                </div>
              </>
            ) : (
              <button className="btn btn-sm btn-danger" disabled={busy} onClick={() => end(l, false)}>Encerrar vínculo</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
