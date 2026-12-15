'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import Avatar from '@/components/Avatar';
import { createClient } from '@/lib/supabase/client';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';
import { fmtDateTime } from '@/lib/utils';

// Comentários de uma sessão: lidos e escritos pelo dono e pelo professor com vínculo ativo.
export default function SessionComments({ sessionId, isOwner }) {
  const supabase = createClient();
  const [meId, setMeId] = useState(null);
  const [comments, setComments] = useState([]);
  const [authors, setAuthors] = useState({});
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => { load(); }, [sessionId]);

  async function load() {
    setLoading(true);
    const { data: sess } = await supabase.auth.getSession(); // local, sem ida ao servidor (o proxy já valida)
    setMeId(sess?.session?.user?.id || null);
    const { data, error } = await supabase.from('session_comments').select('*').eq('session_id', sessionId).order('created_at', { ascending: true });
    if (error) { toast('Erro ao carregar comentários: ' + error.message, 'error'); setLoading(false); return; }
    setComments(data || []);
    const ids = [...new Set((data || []).map((c) => c.author_id))];
    if (ids.length) {
      const { data: ps } = await supabase.from('profiles').select('user_id,display_name,username,avatar_url').in('user_id', ids);
      setAuthors(Object.fromEntries((ps || []).map((p) => [p.user_id, p])));
    }
    setLoading(false);
  }

  async function send() {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    const { error } = await supabase.from('session_comments').insert({ session_id: sessionId, body });
    setSending(false);
    if (error) { toast('Erro ao comentar: ' + error.message, 'error'); return; }
    setText('');
    load();
  }

  async function remove(c) {
    if (!(await confirmDialog({ title: 'Excluir comentário?', message: 'Ele some para todos da conversa.', confirmLabel: 'Excluir' }))) return;
    const { error } = await supabase.from('session_comments').delete().eq('id', c.id);
    if (error) { toast('Erro ao excluir: ' + error.message, 'error'); return; }
    setComments((prev) => prev.filter((x) => x.id !== c.id));
  }

  return (
    <div style={{ marginTop: 16 }}>
      <h3 style={{ margin: '0 0 8px', fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700 }}><Icon name="chat" size={14} /> Comentários</h3>
      {loading ? <div className="faint" style={{ fontSize: 13 }}>Carregando...</div> : !comments.length ? (
        <div className="faint" style={{ fontSize: 13, marginBottom: 8 }}>Nenhum comentário ainda.</div>
      ) : comments.map((c) => {
        const a = authors[c.author_id];
        const mine = c.author_id === meId;
        return (
          <div className="comment" key={c.id}>
            <Avatar url={a?.avatar_url} name={a?.display_name || '?'} size={30} />
            <div className="comment-body">
              <div className="comment-meta"><strong>{mine ? 'Você' : a?.display_name || 'Usuário'}</strong> <span className="faint">{fmtDateTime(c.created_at)}</span></div>
              <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.body}</div>
            </div>
            {(mine || isOwner) && <button className="btn btn-sm btn-ghost" title="Excluir comentário" onClick={() => remove(c)}><Icon name="trash" size={14} /></button>}
          </div>
        );
      })}
      <div className="comment-form">
        <textarea rows={1} maxLength={1000} value={text} onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'; }} placeholder="Escreva um comentário" />
        <button className="btn btn-primary" disabled={sending || !text.trim()} onClick={send}>Enviar</button>
      </div>
    </div>
  );
}
