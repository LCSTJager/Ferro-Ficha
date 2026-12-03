'use client';
import { useEffect, useState } from 'react';
import { peek, put } from '@/lib/cache';
import { SkeletonRows } from '@/components/Skeleton';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';

export default function GymsPage() {
  const supabase = createClient();
  const cached = peek('gyms');
  const [gyms, setGyms] = useState(cached || []);
  const [loading, setLoading] = useState(!cached);
  const [modal, setModal] = useState(null); // {id?, name, city, notes}

  useEffect(() => { load(); }, []);

  async function load() {
    if (!peek('gyms')) setLoading(true);
    const { data, error } = await supabase.from('gyms').select('*').order('name');
    if (error) toast('Erro ao carregar academias.', 'error');
    setGyms(data || []);
    if (!error) put('gyms', data || []);
    setLoading(false);
  }

  function openNew() { setModal({ name: '', city: '', notes: '' }); }
  function openEdit(g) { setModal({ ...g }); }

  async function save() {
    if (!modal.name.trim()) { toast('Dê um nome à academia.', 'error'); return; }
    const payload = { name: modal.name.trim(), city: modal.city?.trim() || null, notes: modal.notes?.trim() || null };
    if (modal.id) {
      const { error } = await supabase.from('gyms').update(payload).eq('id', modal.id);
      if (error) { toast('Erro ao salvar.', 'error'); return; }
    } else {
      const { error } = await supabase.from('gyms').insert(payload);
      if (error) { toast('Erro ao salvar.', 'error'); return; }
    }
    setModal(null);
    toast('Academia salva.', 'success');
    load();
  }

  async function remove(id) {
    if (!(await confirmDialog({ title: 'Excluir academia?', message: 'As sessões já registradas continuam no histórico, só perdem o vínculo com a academia.', confirmLabel: 'Excluir' }))) return;
    const { error } = await supabase.from('gyms').delete().eq('id', id);
    if (error) { toast('Erro ao excluir.', 'error'); return; }
    toast('Academia excluída.');
    load();
  }

  return (
    <div>
      <div className="section-title"><h2>Academias</h2><button className="btn btn-primary" onClick={openNew}>+ Nova academia</button></div>
      {loading ? (
        <SkeletonRows rows={3} />
      ) : !gyms.length ? (
        <div className="empty"><div className="big"><Icon name="building" size={38} /></div>Nenhuma academia cadastrada.</div>
      ) : (
        <div className="grid" style={{ gap: 10 }}>
          {gyms.map((g) => (
            <div key={g.id} className="list-item">
              <div className="main"><h3>{g.name}</h3><div className="faint">{g.city || ''} {g.notes ? '· ' + g.notes : ''}</div></div>
              <div className="actions">
                <button className="btn btn-sm" onClick={() => openEdit(g)} title="Editar"><Icon name="edit" /></button>
                <button className="btn btn-sm btn-danger" onClick={() => remove(g.id)} title="Excluir"><Icon name="trash" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <Modal onClose={() => setModal(null)}>
          <div className="modal-head"><h2>{modal.id ? 'Editar academia' : 'Nova academia'}</h2><button className="icon-btn" onClick={() => setModal(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="field"><label>Nome</label><input value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} /></div>
          <div className="field"><label>Cidade (opcional)</label><input value={modal.city || ''} onChange={(e) => setModal({ ...modal, city: e.target.value })} /></div>
          <div className="field"><label>Observações (opcional)</label><textarea value={modal.notes || ''} onChange={(e) => setModal({ ...modal, notes: e.target.value })} /></div>
          <button className="btn btn-primary btn-block" onClick={save}>Salvar</button>
        </Modal>
      )}
    </div>
  );
}
