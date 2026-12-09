'use client';
import { useEffect, useState } from 'react';
import { peek, put } from '@/lib/cache';
import { SkeletonRows } from '@/components/Skeleton';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import Biset from '@/components/Biset';
import { groupBlocks } from '@/lib/biset';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';
import { CATEGORIES, MUSCLE_GROUPS, plannedSummary, uid } from '@/lib/utils';
import { sanitizeForShare, shareUrl, extractCode } from '@/lib/share';
import MoreMenu from '@/components/MoreMenu';
import Avatar from '@/components/Avatar';
import { normalizeReceived } from '@/lib/share';
import { loadFriends, sendWorkout, loadInbox, respond, loadResponses, markResponsesSeen } from '@/lib/sends';
import { CARDIO_GROUP, CARDIO_PRESETS, INTENSITIES, isCardio } from '@/lib/cardio';

export default function WorkoutsPage() {
  const supabase = createClient();
  const router = useRouter();
  // compartilhar: { workout, code, link } | receber: { value }
  const [share, setShare] = useState(null);
  const [receive, setReceive] = useState(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [friends, setFriends] = useState(null);      // amigos (null = carregando)
  const [sentTo, setSentTo] = useState([]);          // ids que já receberam nesta janela
  const [sendingTo, setSendingTo] = useState(null);
  const [responses, setResponses] = useState([]);    // respostas às fichas que enviei (últimos 3 dias)
  const [inbox, setInbox] = useState([]);            // fichas recebidas aguardando resposta
  const [answering, setAnswering] = useState(null);
  const [typeModal, setTypeModal] = useState(false); // escolha simples / bi-set ao adicionar exercício
  const cached = peek('workouts');
  const [workouts, setWorkouts] = useState(cached || []);
  const [loading, setLoading] = useState(!cached);

  // ficha em edição (null = fechado)
  const [draft, setDraft] = useState(null); // {id?, name, category, customCategory, description, exercises:[]}
  // exercício em edição dentro da ficha (null = fechado)
  const [exDraft, setExDraft] = useState(null); // {index:null|number, name, muscleGroup, notes, sets:[{reps,weight}]}

  useEffect(() => {
    load(); refreshInbox();
    // quem está nesta tela já vê as respostas: não precisa do aviso depois
    loadResponses(supabase).then((list) => {
      markResponsesSeen(list);
      setResponses(list.filter((r) => Date.now() - new Date(r.responded_at).getTime() < 3 * 864e5).slice(0, 3));
    }).catch(() => {});
  }, []);

  async function refreshInbox() { setInbox(await loadInbox(supabase)); }

  async function answer(item, accept) {
    setAnswering(item.id);
    if (accept) {
      const clean = normalizeReceived(item);
      if (!clean) { setAnswering(null); toast('Essa ficha veio inválida.', 'error'); return; }
      const { error } = await supabase.from('workouts').insert(clean);
      if (error) { setAnswering(null); toast('Erro ao adicionar a ficha: ' + error.message, 'error'); return; }
    }
    const { error: e2 } = await respond(supabase, item.id, accept ? 'accepted' : 'declined');
    setAnswering(null);
    if (e2) toast('Não consegui registrar a resposta.', 'error');
    else toast(accept ? 'Ficha adicionada.' : 'Ficha recusada.', accept ? 'success' : '');
    setInbox((prev) => prev.filter((x) => x.id !== item.id));
    if (accept) load();
  }

  async function load() {
    if (!peek('workouts')) setLoading(true);
    const { data, error } = await supabase.from('workouts').select('*').order('created_at', { ascending: false });
    if (error) toast('Erro ao carregar fichas.', 'error');
    setWorkouts(data || []);
    if (!error) put('workouts', data || []);
    setLoading(false);
  }

  function openNew() {
    setDraft({ name: '', category: 'Push', customCategory: '', description: '', exercises: [] });
  }
  function openEdit(w) {
    setDraft({
      id: w.id,
      name: w.name,
      category: CATEGORIES.includes(w.category) ? w.category : '__custom__',
      customCategory: CATEGORIES.includes(w.category) ? '' : w.category,
      description: w.description || '',
      exercises: JSON.parse(JSON.stringify(w.exercises || [])),
    });
  }

  async function duplicate(w) {
    const copy = {
      name: w.name + ' (cópia)',
      category: w.category,
      description: w.description,
      exercises: (w.exercises || []).map((e) => ({ ...e, id: uid() })),
    };
    const { error } = await supabase.from('workouts').insert(copy);
    if (error) { toast('Erro ao duplicar.', 'error'); return; }
    toast('Ficha duplicada.');
    load();
  }

  function openShare(w) {
    setSentTo([]);
    setShare({ workout: w, mode: 'menu' });
  }

  async function openFriends() {
    setShare((s) => ({ ...s, mode: 'friends' }));
    if (friends === null) setFriends(await loadFriends(supabase));
  }

  async function sendTo(friend) {
    setSendingTo(friend.user_id);
    const { error } = await sendWorkout(supabase, share.workout, friend.user_id);
    setSendingTo(null);
    if (error) { toast('Não consegui enviar: ' + error.message, 'error'); return; }
    setSentTo((prev) => [...prev, friend.user_id]);
    toast('Enviada para ' + friend.display_name + '.', 'success');
  }

  async function makeLink() {
    const w = share.workout;
    setShareBusy(true);
    // uma ficha tem um link só: compartilhar de novo atualiza a cópia com a versão atual
    const snapshot = {
      workout_id: w.id,
      name: w.name,
      category: w.category,
      description: w.description || '',
      exercises: sanitizeForShare(w.exercises),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase.from('shared_workouts').upsert(snapshot, { onConflict: 'workout_id' }).select('code').single();
    setShareBusy(false);
    if (error || !data) { toast('Erro ao gerar o link: ' + (error?.message || 'tente de novo.'), 'error'); return; }
    setShare({ workout: w, mode: 'link', code: data.code, link: shareUrl(data.code) });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(share.link);
      toast('Link copiado.', 'success');
    } catch {
      toast('Não consegui copiar. Selecione o link.', 'error');
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: share.workout.name, text: 'Ficha de treino no Ferro & Ficha', url: share.link });
    } catch { /* pessoa cancelou */ }
  }

  async function stopSharing() {
    if (!(await confirmDialog({ title: 'Parar de compartilhar?', message: 'O link para de funcionar. Quem já adicionou fica com a cópia.', confirmLabel: 'Desativar link' }))) return;
    const { error } = await supabase.from('shared_workouts').delete().eq('code', share.code);
    if (error) { toast('Erro ao desativar o link: ' + error.message, 'error'); return; }
    setShare(null);
    toast('Link desativado.');
  }

  function goReceive() {
    const code = extractCode(receive?.value);
    if (!code) { toast('Cole o link ou o código da ficha.', 'error'); return; }
    setReceive(null);
    router.push('/compartilhado?c=' + encodeURIComponent(code));
  }

  async function remove(id) {
    if (!(await confirmDialog({ title: 'Excluir ficha?', message: 'O histórico continua intacto.', confirmLabel: 'Excluir' }))) return;
    const { error } = await supabase.from('workouts').delete().eq('id', id);
    if (error) { toast('Erro ao excluir.', 'error'); return; }
    toast('Ficha excluída.');
    load();
  }

  async function saveWorkout() {
    if (!draft.name.trim()) { toast('Dê um nome à ficha.', 'error'); return; }
    const category = draft.category === '__custom__' ? (draft.customCategory.trim() || 'Personalizada') : draft.category;
    const payload = { name: draft.name.trim(), category, description: draft.description.trim(), exercises: draft.exercises };
    if (draft.id) {
      const { error } = await supabase.from('workouts').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', draft.id);
      if (error) { toast('Erro ao salvar.', 'error'); return; }
    } else {
      const { error } = await supabase.from('workouts').insert(payload);
      if (error) { toast('Erro ao salvar.', 'error'); return; }
    }
    setDraft(null);
    toast('Ficha salva.', 'success');
    load();
  }

  // -------- exercícios dentro da ficha em edição --------
  // move um bloco inteiro (exercício simples ou bi-set) para cima/baixo
  function moveBlock(bi, dir) {
    const blks = groupBlocks(draft.exercises);
    const bj = bi + dir;
    if (bj < 0 || bj >= blks.length) return;
    [blks[bi], blks[bj]] = [blks[bj], blks[bi]];
    setDraft({ ...draft, exercises: blks.flatMap((b) => b.idxs.map((i) => draft.exercises[i])) });
  }
  function removeExercise(i) {
    const arr = [...draft.exercises];
    arr.splice(i, 1);
    setDraft({ ...draft, exercises: arr });
  }
  function openNewExercise(groupId, biStep) {
    setExDraft({ index: null, name: '', muscleGroup: MUSCLE_GROUPS[0], notes: '', sets: [{ reps: 10, weight: '' }], groupId, biStep });
  }
  function openNewCardio() {
    setExDraft({ index: null, kind: 'cardio', name: '', notes: '', minutes: 20, intensity: 2 });
  }
  function openEditExercise(i) {
    const e = draft.exercises[i];
    if (isCardio(e)) {
      const ps = e.plannedSets?.[0] || {};
      setExDraft({ index: i, kind: 'cardio', name: e.name, notes: e.notes || '', minutes: ps.minutes ?? 20, intensity: ps.intensity ?? 2 });
      return;
    }
    setExDraft({ index: i, name: e.name, muscleGroup: e.muscleGroup, notes: e.notes || '', sets: JSON.parse(JSON.stringify(e.plannedSets)) });
  }
  function updateDraftSet(i, field, value) {
    const sets = [...exDraft.sets];
    sets[i] = { ...sets[i], [field]: field === 'weight' ? value : (parseInt(value) || 1) };
    setExDraft({ ...exDraft, sets });
  }
  function addDraftSet() {
    const last = exDraft.sets[exDraft.sets.length - 1];
    setExDraft({ ...exDraft, sets: [...exDraft.sets, { reps: last ? last.reps : 10, weight: last ? last.weight : '' }] });
  }
  function removeDraftSet(i) {
    if (exDraft.sets.length <= 1) return;
    const sets = [...exDraft.sets];
    sets.splice(i, 1);
    setExDraft({ ...exDraft, sets });
  }
  function saveExercise() {
    if (!exDraft.name.trim()) { toast('Dê um nome ao exercício.', 'error'); return; }
    const cardio = exDraft.kind === 'cardio';
    const ex = {
      id: exDraft.index != null ? draft.exercises[exDraft.index].id : uid(),
      name: exDraft.name.trim(),
      muscleGroup: cardio ? CARDIO_GROUP : exDraft.muscleGroup,
      ...(cardio ? { kind: 'cardio' } : {}),
      notes: exDraft.notes.trim(),
      plannedSets: cardio ? [{ minutes: Math.max(parseInt(exDraft.minutes) || 1, 1), intensity: exDraft.intensity, reps: '', weight: '' }] : exDraft.sets.map((s) => ({ reps: parseInt(s.reps) || 1, weight: s.weight === '' || s.weight == null ? '' : parseFloat(s.weight) })),
    };
    const gid = exDraft.index != null ? draft.exercises[exDraft.index].groupId : exDraft.groupId;
    if (gid) ex.groupId = gid;
    const arr = [...draft.exercises];
    if (exDraft.index != null) arr[exDraft.index] = ex;
    else arr.push(ex);
    setDraft({ ...draft, exercises: arr });
    // bi-set novo: depois do primeiro exercício abre o segundo, já agrupado
    if (exDraft.index == null && exDraft.biStep === 1) openNewExercise(exDraft.groupId, 2);
    else setExDraft(null);
  }

  return (
    <div>
      <div className="section-title">
        <h2>Fichas</h2>
        <div className="row" style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-primary" onClick={openNew}>+ Novo</button>
          <MoreMenu items={[
            { label: 'Receber por link', icon: 'download', onClick: () => setReceive({ value: '' }) },
            { label: 'Academias', icon: 'building', onClick: () => router.push('/gyms') },
          ]} />
        </div>
      </div>

      {inbox.length > 0 && (
        <div className="inbox">
          <div className="inbox-title">Recebidas ({inbox.length})</div>
          {inbox.map((it) => {
            const exs = Array.isArray(it.exercises) ? it.exercises : [];
            const names = exs.slice(0, 3).map((e) => e.name).join(', ') + (exs.length > 3 ? ` +${exs.length - 3}` : '');
            return (
              <div className="inbox-item" key={it.id}>
                <div className="link-row main">
                  <Avatar url={it.sender.avatar_url} name={it.sender.display_name} size={36} />
                  <div style={{ minWidth: 0 }}>
                    <div className="faint" style={{ fontSize: 13 }}>{it.sender.display_name} enviou</div>
                    <h3 style={{ margin: 0 }}>{it.name}</h3>
                  </div>
                </div>
                <div className="faint" style={{ fontSize: 13 }}>{exs.length} {exs.length === 1 ? 'exercício' : 'exercícios'}{names ? ' · ' + names : ''}</div>
                <div className="inbox-actions">
                  <button className="btn" disabled={answering === it.id} onClick={() => answer(it, false)}>Recusar</button>
                  <button className="btn btn-primary" disabled={answering === it.id} onClick={() => answer(it, true)}>Aceitar</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {responses.length > 0 && (
        <div className="inbox">
          <div className="inbox-title">Respostas</div>
          {responses.map((r) => (
            <div className="resp-row" key={r.id}>
              <Avatar url={r.who.avatar_url} name={r.who.display_name} size={28} />
              <span><b>{r.who.display_name}</b> {r.status === 'accepted' ? 'aceitou' : 'recusou'} <b>{r.name}</b></span>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <SkeletonRows rows={4} />
      ) : !workouts.length ? (
        <div className="empty"><div className="big"><Icon name="clipboard" size={38} /></div>Nenhuma ficha cadastrada. Crie a primeira!</div>
      ) : (
        <div className="grid" style={{ gap: 10 }}>
          {workouts.map((w) => (
            <div key={w.id} className="list-item tap" onClick={() => openEdit(w)}>
              <div className="main">
                <h3>{w.name} {w.coach_id ? <span className="tag" style={{ marginLeft: 6 }}>do professor</span> : null}</h3>
                <div className="faint">{w.category} · {(w.exercises || []).length} exercícios {w.description ? '· ' + w.description : ''}</div>
              </div>
              <MoreMenu items={[
                { label: 'Compartilhar', icon: 'share', disabled: shareBusy, onClick: () => openShare(w) },
                { label: 'Duplicar', icon: 'copy', onClick: () => duplicate(w) },
                { label: 'Excluir', icon: 'trash', danger: true, onClick: () => remove(w.id) },
              ]} />
            </div>
          ))}
        </div>
      )}

      {draft && !exDraft && (
        <Modal onClose={() => setDraft(null)}>
          <div className="modal-head"><h2>{draft.id ? 'Editar ficha' : 'Nova ficha'}</h2><button className="icon-btn" onClick={() => setDraft(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="field"><label>Nome da ficha</label><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ex: Push Day A" /></div>
          <div className="grid grid-2">
            <div className="field">
              <label>Categoria</label>
              <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                <option value="__custom__">Personalizada...</option>
              </select>
            </div>
            {draft.category === '__custom__' && (
              <div className="field"><label>Nome da categoria</label><input value={draft.customCategory} onChange={(e) => setDraft({ ...draft, customCategory: e.target.value })} /></div>
            )}
          </div>
          <div className="field"><label>Descrição (opcional)</label><textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>

          <div className="section-title" style={{ marginTop: 6 }}>
            <h3 style={{ fontSize: 16, fontFamily: 'var(--font-body)', fontWeight: 700 }}>Exercícios</h3>
            <button className="btn btn-sm" onClick={() => setTypeModal(true)}>+ Adicionar</button>
          </div>
          {!draft.exercises.length ? (
            <div className="faint" style={{ padding: '8px 0' }}>Nenhum exercício ainda.</div>
          ) : (
            groupBlocks(draft.exercises).map((blk, bi, blks) => {
              const arrows = (
                <div className="reorder-btns">
                  <button className="btn btn-sm" disabled={bi === 0} onClick={() => moveBlock(bi, -1)} title="Subir"><Icon name="up" /></button>
                  <button className="btn btn-sm" disabled={bi === blks.length - 1} onClick={() => moveBlock(bi, 1)} title="Descer"><Icon name="down" /></button>
                </div>
              );
              const isBi = blk.idxs.length > 1;
              const rows = blk.idxs.map((i) => {
                const ex = draft.exercises[i];
                return (
                  <div className="ex-row" key={ex.id}>
                    <div className="top">
                      <div>
                        <strong>{ex.name}</strong>
                        <div className="meta">{ex.muscleGroup} · {plannedSummary(ex.plannedSets)}</div>
                      </div>
                      <div className="row">
                        {!isBi && arrows}
                        <button className="btn btn-sm" onClick={() => openEditExercise(i)} title="Editar"><Icon name="edit" /></button>
                        <button className="btn btn-sm btn-danger" onClick={() => removeExercise(i)} title="Remover"><Icon name="trash" /></button>
                      </div>
                    </div>
                    {ex.notes ? <div className="meta">{ex.notes}</div> : null}
                  </div>
                );
              });
              return isBi ? <Biset key={blk.key} right={<div className="row" style={{ gap: 6 }}>
                <button className="btn btn-sm" disabled={bi === 0} onClick={() => moveBlock(bi, -1)} title="Subir bi-set"><Icon name="up" /></button>
                <button className="btn btn-sm" disabled={bi === blks.length - 1} onClick={() => moveBlock(bi, 1)} title="Descer bi-set"><Icon name="down" /></button>
              </div>}>{rows}</Biset> : rows;
            })
          )}

          <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={saveWorkout}>Salvar</button>
        </Modal>
      )}

      {typeModal && (
        <Modal onClose={() => setTypeModal(false)}>
          <div className="modal-head"><h2>Adicionar exercício</h2><button className="icon-btn" onClick={() => setTypeModal(false)} aria-label="Fechar"><Icon name="x" /></button></div>
          <p className="faint">O que vamos adicionar?</p>
          <div className="grid" style={{ gap: 10 }}>
            <button className="list-item type-choice" onClick={() => { setTypeModal(false); openNewExercise(); }}>
              <Icon name="dumbbell" size={22} />
              <div className="main"><h3>Simples</h3><div className="faint">Um exercício, séries normais.</div></div>
            </button>
            <button className="list-item type-choice" onClick={() => { setTypeModal(false); openNewExercise(uid(), 1); }}>
              <Icon name="link" size={22} />
              <div className="main"><h3>Bi-set</h3><div className="faint">Dois seguidos, sem pausa.</div></div>
            </button>
            <button className="list-item type-choice" onClick={() => { setTypeModal(false); openNewCardio(); }}>
              <Icon name="activity" size={22} />
              <div className="main"><h3>Cardio</h3><div className="faint">Tempo e intensidade, sem séries.</div></div>
            </button>
          </div>
        </Modal>
      )}

      {draft && exDraft && (
        <Modal onClose={() => setExDraft(null)}>
          <div className="modal-head"><h2>{exDraft.index != null ? 'Editar exercício' : exDraft.biStep ? 'Bi-set · exercício ' + exDraft.biStep + ' de 2' : 'Novo exercício'}</h2><button className="icon-btn" onClick={() => setExDraft(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="field"><label>Nome</label><input value={exDraft.name} onChange={(e) => setExDraft({ ...exDraft, name: e.target.value })} placeholder={exDraft.kind === 'cardio' ? 'Ex: Esteira' : 'Ex: Supino reto'} /></div>
          {exDraft.kind === 'cardio' ? (<>
            <div className="preset-row">{CARDIO_PRESETS.map((n) => <button key={n} type="button" onClick={() => setExDraft({ ...exDraft, name: n })}>{n}</button>)}</div>
            <div className="field"><label>Tempo (min)</label><input type="number" min="1" value={exDraft.minutes} onChange={(e) => setExDraft({ ...exDraft, minutes: e.target.value })} /></div>
            <div className="field">
              <label>Intensidade</label>
              <div className="intensity">
                {INTENSITIES.map((it) => <button key={it.v} type="button" className={'int-chip' + (exDraft.intensity === it.v ? ' on' : '')} onClick={() => setExDraft({ ...exDraft, intensity: it.v })}>{it.label}</button>)}
              </div>
            </div>
            <div className="field"><label>Observações</label><textarea value={exDraft.notes} onChange={(e) => setExDraft({ ...exDraft, notes: e.target.value })} /></div>
            <button className="btn btn-primary btn-block" onClick={saveExercise}>Salvar</button>
          </>) : (<>
          <div className="field">
            <label>Grupo muscular</label>
            <select value={exDraft.muscleGroup} onChange={(e) => setExDraft({ ...exDraft, muscleGroup: e.target.value })}>
              {MUSCLE_GROUPS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <label>Séries planejadas <span className="faint" style={{ textTransform: 'none' }}>(cada uma pode ser diferente)</span></label>
          <div className="set-row" style={{ gridTemplateColumns: '28px 1fr 1fr 32px', marginBottom: 4 }}>
            <span></span><span>Reps</span><span>Peso (kg)</span><span></span>
          </div>
          {exDraft.sets.map((s, i) => (
            <div className="set-row" style={{ gridTemplateColumns: '28px 1fr 1fr 32px' }} key={i}>
              <span>{i + 1}</span>
              <input type="number" min="1" value={s.reps} onChange={(e) => updateDraftSet(i, 'reps', e.target.value)} />
              <input type="number" step="0.5" value={s.weight} onChange={(e) => updateDraftSet(i, 'weight', e.target.value)} />
              <button className="btn btn-sm btn-danger" disabled={exDraft.sets.length <= 1} onClick={() => removeDraftSet(i)} title="Remover série"><Icon name="x" /></button>
            </div>
          ))}
          <button className="btn btn-sm" style={{ margin: '6px 0 12px' }} onClick={addDraftSet}>+ Série</button>
          <div className="field"><label>Observações</label><textarea value={exDraft.notes} onChange={(e) => setExDraft({ ...exDraft, notes: e.target.value })} /></div>
          <button className="btn btn-primary btn-block" onClick={saveExercise}>Salvar</button>
          </>)}
        </Modal>
      )}

      {share && (
        <Modal onClose={() => setShare(null)}>
          <div className="modal-head"><h2>Compartilhar ficha</h2><button className="icon-btn" onClick={() => setShare(null)} aria-label="Fechar"><Icon name="x" /></button></div>

          {share.mode === 'menu' && (
            <>
              <p className="faint">Vai só a ficha: exercícios e séries. Sem cargas nem histórico.</p>
              <div className="grid" style={{ gap: 8 }}>
                <button className="btn btn-primary btn-block" onClick={openFriends}>Enviar para amigo</button>
                <button className="btn btn-block" disabled={shareBusy} onClick={makeLink}>{shareBusy ? 'Gerando...' : 'Copiar link'}</button>
              </div>
            </>
          )}

          {share.mode === 'friends' && (
            <>
              <p className="faint">Seus amigos escolhem se aceitam a ficha.</p>
              {friends === null ? <div className="empty">Carregando amigos...</div>
                : !friends.length ? <div className="empty">Sem amigos por aqui ainda. Quando vocês se seguirem, a pessoa aparece aqui.</div>
                : (
                  <div className="grid" style={{ gap: 8 }}>
                    {friends.map((f) => (
                      <div className="list-item" key={f.user_id}>
                        <div className="link-row main"><Avatar url={f.avatar_url} name={f.display_name} size={36} /><h3 style={{ margin: 0 }}>{f.display_name}</h3></div>
                        <div className="actions">
                          <button className="btn" disabled={sendingTo === f.user_id || sentTo.includes(f.user_id)} onClick={() => sendTo(f)}>
                            {sentTo.includes(f.user_id) ? 'Enviada' : sendingTo === f.user_id ? 'Enviando...' : 'Enviar'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              <button className="btn btn-block" style={{ marginTop: 10 }} onClick={() => setShare((s) => ({ ...s, mode: 'menu' }))}>Voltar</button>
            </>
          )}

          {share.mode === 'link' && (
            <>
              <p className="faint">Quem abrir o link vê a ficha e escolhe se adiciona.</p>
              <div className="field"><label>Link</label><input readOnly value={share.link} onFocus={(e) => e.target.select()} /></div>
              <div className="grid" style={{ gap: 8 }}>
                <button className="btn btn-primary btn-block" onClick={copyLink}>Copiar link</button>
                {typeof navigator !== 'undefined' && navigator.share && <button className="btn btn-block" onClick={nativeShare}>Compartilhar</button>}
                <button className="btn btn-danger btn-block" onClick={stopSharing}>Parar</button>
              </div>
            </>
          )}
        </Modal>
      )}

      {receive && (
        <Modal onClose={() => setReceive(null)}>
          <div className="modal-head"><h2>Receber ficha</h2><button className="icon-btn" onClick={() => setReceive(null)} aria-label="Fechar"><Icon name="x" /></button></div>
          <p className="faint">Cole o link ou o código. Você vê a ficha antes de adicionar.</p>
          <div className="field"><label>Link ou código</label><input value={receive.value} onChange={(e) => setReceive({ value: e.target.value })} placeholder="https://.../compartilhado?c=..." autoFocus /></div>
          <button className="btn btn-primary btn-block" onClick={goReceive}>Ver ficha</button>
        </Modal>
      )}
    </div>
  );
}
