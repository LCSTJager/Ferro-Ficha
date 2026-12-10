'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import Modal from '@/components/Modal';
import { toast } from '@/lib/toast';
import { confirmDialog } from '@/lib/confirm';
import { refreshMyStats } from '@/lib/profile';
import { findNewRecords } from '@/lib/achievements';
import CelebrationCard from '@/components/CelebrationCard';
import Biset from '@/components/Biset';
import Digits from '@/components/Digits';
import MoreMenu from '@/components/MoreMenu';
import { CARDIO_GROUP, CARDIO_PRESETS, INTENSITIES, isCardio, cardioText, exerciseLine } from '@/lib/cardio';
import { groupBlocks } from '@/lib/biset';
import { diffWorkout, describeChange, applySessionToWorkout } from '@/lib/workoutSync';
import {
  fmtDuration, loadActiveSession, saveActiveSession, clearActiveSession,
  calcSessionVolume, plannedSummary, uid, MUSCLE_GROUPS,
} from '@/lib/utils';
import { fetchExerciseHistory, buildSetsWithPlaceholders, normName } from '@/lib/history';

export default function SessionPage() {
  const supabase = createClient();
  const router = useRouter();
  const [session, setSession] = useState(undefined); // undefined = ainda não carregou, null = não há sessão
  const [elapsed, setElapsed] = useState(0);
  const [gyms, setGyms] = useState([]);
  const [library, setLibrary] = useState([]); // exercícios das fichas + os já feitos em sessões anteriores (inclui avulsos)
  const [history, setHistory] = useState(new Map()); // última ocorrência de cada exercício, por nome
  const [addModal, setAddModal] = useState(null); // null | 'type' | 'pick'
  const [addKind, setAddKind] = useState('simple'); // 'simple' | 'biset' | 'replace'
  const [replaceIdx, setReplaceIdx] = useState(null); // exercício que está sendo substituído
  const [replaceAsk, setReplaceAsk] = useState(null); // { newEx }: pergunta se mantém as cargas
  const [sync, setSync] = useState(null);             // { workout, changes }: diferenças entre a sessão e a ficha
  const [syncApply, setSyncApply] = useState(false);
  const [picked, setPicked] = useState([]); // exercícios escolhidos para o bi-set (já no formato da sessão)
  const [adhoc, setAdhoc] = useState({ name: '', muscleGroup: MUSCLE_GROUPS[0], sets: 3, reps: 10 });
  const [cardioDraft, setCardioDraft] = useState({ name: '', minutes: 20, intensity: 2 });
  const [openIdx, setOpenIdx] = useState(null); // bloco aberto (null = o primeiro pendente, -1 = nenhum)
  const scrolled = useRef(false);
  const [pill, setPill] = useState(false); // topo da tela fora de vista: mostra a pílula flutuante
  const headRef = useRef(null);
  const [topOff, setTopOff] = useState(76); // altura da barra fixa do app: a pílula fica logo abaixo dela
  const [finishModal, setFinishModal] = useState(false);
  const [finishForm, setFinishForm] = useState({ rating: 8, energy: 7, feeling: '', gymId: '', notes: '', saveAsWorkout: false, workoutName: '' });
  const [saving, setSaving] = useState(false);
  const [celebration, setCelebration] = useState(null); // dados do card de conquista após finalizar
  const tickRef = useRef(null);
  // descanso entre séries: 0 = desligado; o fim é um horário, então segue certo com a tela apagada
  const [restBy, setRestBy] = useState({});   // descanso por exercício (nome normalizado → segundos), lembrado entre treinos
  const [restWho, setRestWho] = useState(null); // exercício do descanso em andamento: { key, name }
  const [restCfg, setRestCfg] = useState(null); // exercício cujo descanso está sendo ajustado: { key, name }
  const [restEnd, setRestEnd] = useState(null);
  const [restLeft, setRestLeft] = useState(0);
  const createdWorkoutRef = useRef(null); // ficha criada ao finalizar, caso o salvamento da sessão precise ser repetido

  useEffect(() => {
    const s = loadActiveSession();
    // sessões iniciadas antes do "feito por série": o exercício marcado vale para todas as séries
    s?.exercises?.forEach((ex) => ex.sets?.forEach((set) => { if (set.done === undefined) set.done = !!ex.completed; }));
    setSession(s);
    loadSupport();
  }, []);

  useEffect(() => {
    if (!session) return;
    const tick = () => setElapsed((Date.now() - new Date(session.startTime).getTime()) / 1000);
    tick();
    tickRef.current = setInterval(tick, 1000);
    return () => clearInterval(tickRef.current);
  }, [session?.startTime]);

  useEffect(() => {
    try { setRestBy(JSON.parse(localStorage.getItem('ferroficha_rest_by_ex') || '{}') || {}); } catch {}
  }, []);

  useEffect(() => {
    if (!restEnd) return;
    const tick = () => {
      const left = Math.ceil((restEnd - Date.now()) / 1000);
      if (left > 0) { setRestLeft(left); return; }
      setRestEnd(null);
      try { navigator.vibrate?.([200, 100, 200]); } catch {}
      toast('Descanso acabou');
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [restEnd]);

  const REST_DEFAULT = 90;
  const REST_OPTIONS = [[0, 'Sem'], [45, '45 s'], [60, '1 min'], [90, '1:30'], [120, '2 min'], [180, '3 min'], [240, '4 min']];
  const restKey = (ex) => normName(ex.name);
  const restFor = (ex) => (restBy[restKey(ex)] ?? REST_DEFAULT);
  const restText = (secs) => (secs ? (REST_OPTIONS.find((o) => o[0] === secs)?.[1] || fmtDuration(secs)) : 'sem');
  function chooseRest(who, secs) {
    const next = { ...restBy, [who.key]: secs };
    setRestBy(next);
    try { localStorage.setItem('ferroficha_rest_by_ex', JSON.stringify(next)); } catch {}
    // se esse exercício está descansando agora, o novo tempo vale já
    if (restEnd && restWho?.key === who.key) setRestEnd(secs > 0 ? Date.now() + secs * 1000 : null);
    setRestCfg(null);
  }

  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const bar = document.querySelector('.topbar');
    const off = bar ? bar.offsetHeight : 68;
    setTopOff(off + 8);
    // o topo da caixa some atrás da barra fixa: conta como "fora de vista" a partir dali
    const io = new IntersectionObserver(([e]) => setPill(!e.isIntersecting), { threshold: 0, rootMargin: `-${off}px 0px 0px 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, [!!session]);

  useEffect(() => {
    if (openIdx == null) return;
    if (!scrolled.current) { scrolled.current = true; }
    const el = document.getElementById('blk-' + openIdx);
    if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [openIdx]);

  async function loadSupport() {
    const [{ data: g }, { data: w }] = await Promise.all([
      supabase.from('gyms').select('id,name').order('name'),
      supabase.from('workouts').select('exercises'),
    ]);
    setGyms(g || []);

    let hist = new Map();
    try {
      hist = await fetchExerciseHistory(supabase);
    } catch (err) {
      console.error('Erro ao buscar histórico de exercícios:', err);
      toast('Não consegui buscar suas cargas anteriores.', 'error');
    }
    setHistory(hist);

    // Biblioteca: exercícios das fichas primeiro; depois os que só existem no
    // histórico (ex.: avulsos adicionados em treinos anteriores).
    const map = new Map();
    (w || []).forEach((wk) => (wk.exercises || []).forEach((e) => {
      const key = normName(e.name);
      if (key && !map.has(key)) map.set(key, { key, id: e.id, name: e.name, muscleGroup: e.muscleGroup, plannedSets: e.plannedSets || [] });
    }));
    hist.forEach((h, key) => {
      if (!map.has(key)) {
        map.set(key, {
          key, id: uid(), name: h.name, muscleGroup: h.muscleGroup,
          plannedSets: h.sets.map((s) => ({ reps: s.reps, weight: s.weight })),
          fromHistory: true,
        });
      }
    });
    setLibrary([...map.values()].sort((a, b) => a.name.localeCompare(b.name)));
  }

  function persist(next) {
    setSession(next);
    saveActiveSession(next);
  }

  function updateSet(ei, si, field, value) {
    const next = structuredClone(session);
    next.exercises[ei].sets[si][field] = field === 'notes' ? value : (value === '' ? '' : parseFloat(value));
    persist(next);
  }
  function addSet(ei) {
    const next = structuredClone(session);
    const sets = next.exercises[ei].sets;
    const last = sets[sets.length - 1];
    sets.push({
      setNumber: sets.length + 1,
      weight: '', reps: '',
      weightPlaceholder: last ? (last.weight !== '' ? last.weight : last.weightPlaceholder) : '',
      repsPlaceholder: last ? (last.reps !== '' ? last.reps : last.repsPlaceholder) : '',
      notesPlaceholder: last ? (last.notes || last.notesPlaceholder || '') : '',
      notes: '',
      done: false,
    });
    next.exercises[ei].completed = false;
    persist(next);
  }
  function removeSet(ei) {
    const next = structuredClone(session);
    const ex = next.exercises[ei];
    ex.sets.pop();
    ex.completed = ex.sets.length > 0 && ex.sets.every((x) => x.done);
    persist(next);
  }
  // Preenche um campo (ou a série inteira) com o valor mostrado como dica —
  // evita redigitar quando o peso/reps foi igual ao da última vez.
  function fillSetFromPlaceholder(ei, si) {
    const next = structuredClone(session);
    const set = next.exercises[ei].sets[si];
    if (set.weightPlaceholder !== '' && set.weightPlaceholder != null) set.weight = set.weightPlaceholder;
    if (set.repsPlaceholder !== '' && set.repsPlaceholder != null) set.reps = set.repsPlaceholder;
    persist(next);
  }
  function fillAllSetsFromPlaceholder(ei) {
    const next = structuredClone(session);
    next.exercises[ei].sets.forEach((set) => {
      if (set.weightPlaceholder !== '' && set.weightPlaceholder != null) set.weight = set.weightPlaceholder;
      if (set.repsPlaceholder !== '' && set.repsPlaceholder != null) set.reps = set.repsPlaceholder;
      if (!set.notes && set.notesPlaceholder) set.notes = set.notesPlaceholder;
    });
    persist(next);
  }
  // "feito" de uma série; o exercício fica feito quando todas as séries estão feitas
  function toggleSetDone(ei, si) {
    const next = structuredClone(session);
    const ex = next.exercises[ei];
    ex.sets[si].done = !ex.sets[si].done;
    ex.completed = ex.sets.every((x) => x.done);
    persist(next);
    advanceIfBlockDone(next, ei);
    offerFinishIfAllDone(session, next);
    // série feita (não no último exercício): começa o descanso; desmarcar cancela
    if (!ex.sets[si].done) setRestEnd(null);
    else if (restFor(ex) > 0 && !isCardio(ex) && !allExercisesDone(next)) {
      setRestWho({ key: restKey(ex), name: ex.name });
      setRestEnd(Date.now() + restFor(ex) * 1000);
    }
  }
  // botão geral do exercício: marca todas as séries; se já estavam todas feitas, desmarca
  function toggleExerciseDone(ei) {
    const next = structuredClone(session);
    const ex = next.exercises[ei];
    const all = !ex.sets.every((x) => x.done);
    ex.sets.forEach((x) => { x.done = all; });
    ex.completed = all;
    persist(next);
    if (all) advanceIfBlockDone(next, ei);
    offerFinishIfAllDone(session, next);
  }
  const exDone = (e) => e.sets.length > 0 && e.sets.every((x) => x.done);
  const blockDone = (sess, blk) => blk.idxs.every((i) => exDone(sess.exercises[i]));
  // concluiu o bloco (exercício ou bi-set): recolhe e abre o próximo pendente
  function advanceIfBlockDone(after, ei) {
    const bl = groupBlocks(after.exercises);
    const cur = bl.findIndex((b) => b.idxs.includes(ei));
    if (cur < 0 || !blockDone(after, bl[cur])) return;
    const order = [...bl.keys()];
    const nxt = [...order.slice(cur + 1), ...order.slice(0, cur)].find((i) => !blockDone(after, bl[i]));
    setOpenIdx(nxt == null ? -1 : nxt);
  }
  const allExercisesDone = (sess) => sess.exercises.length > 0 && sess.exercises.every((e) => e.sets.length > 0 && e.sets.every((x) => x.done));
  // quando o último exercício pendente é marcado, oferece finalizar o treino
  async function offerFinishIfAllDone(before, after) {
    if (allExercisesDone(before) || !allExercisesDone(after)) return;
    const ok = await confirmDialog({
      tone: 'success',
      title: 'Treino completo!',
      message: 'Tudo feito! Finalizar o treino?',
      confirmLabel: 'Finalizar treino',
      cancelLabel: 'Ainda não',
    });
    if (ok) requestFinish(after);
  }
  async function removeExerciseFromSession(ei) {
    const removed = structuredClone(session.exercises[ei]);
    const next = structuredClone(session);
    next.exercises.splice(ei, 1);
    persist(next);
    toast('Exercício removido.', '', {
      label: 'Desfazer',
      onClick: () => {
        const cur = structuredClone(loadActiveSession() || next);
        cur.exercises.splice(Math.min(ei, cur.exercises.length), 0, removed);
        persist(cur);
      },
    });
  }
  function buildLibraryEx(e) {
    const plannedSets = e.plannedSets || [];
    return {
      exerciseId: e.id, name: e.name, muscleGroup: e.muscleGroup,
      plannedSummary: e.fromHistory ? '' : plannedSummary(plannedSets),
      completed: false,
      sets: buildSetsWithPlaceholders(plannedSets, history.get(normName(e.name))?.sets),
    };
  }
  function buildAdhocEx(forceSets) {
    const sets = forceSets || parseInt(adhoc.sets) || 1;
    const reps = parseInt(adhoc.reps) || 1;
    const planned = Array.from({ length: sets }, () => ({ reps, weight: '' }));
    return {
      exerciseId: uid(), name: adhoc.name.trim(), muscleGroup: adhoc.muscleGroup,
      plannedSummary: plannedSummary(planned),
      completed: false,
      // se o nome já foi usado antes, as cargas da última vez entram como placeholder
      sets: buildSetsWithPlaceholders(planned, history.get(normName(adhoc.name))?.sets),
    };
  }
  function buildCardioEx() {
    const minutes = parseFloat(cardioDraft.minutes) || 0;
    const planned = [{ minutes, intensity: cardioDraft.intensity }];
    return {
      exerciseId: uid(), name: cardioDraft.name.trim(), muscleGroup: CARDIO_GROUP, kind: 'cardio',
      plannedSummary: cardioText(planned[0]), completed: false,
      sets: [{ setNumber: 1, weight: '', reps: '', minutes: minutes || '', intensity: cardioDraft.intensity, notes: '', done: false }],
    };
  }
  function commitCardio() {
    if (!cardioDraft.name.trim()) { toast('Dê um nome ao cardio.', 'error'); return; }
    const next = structuredClone(session);
    next.exercises.push(buildCardioEx());
    persist(next);
    setOpenIdx(groupBlocks(next.exercises).length - 1);
    closeAdd();
    setCardioDraft({ name: '', minutes: 20, intensity: 2 });
    toast('Cardio adicionado.', 'success');
  }
  function closeAdd() { setAddModal(null); setPicked([]); setAddKind('simple'); setReplaceIdx(null); }

  // ---- Substituir exercício ----
  const setHasValue = (x) => (x.weight !== '' && x.weight != null) || (x.reps !== '' && x.reps != null);
  function startReplace(ei) {
    setReplaceIdx(ei); setAddKind('replace'); setPicked([]); setAddModal('pick');
  }
  function askReplace(newEx) {
    const old = session.exercises[replaceIdx];
    if (!old) { closeAdd(); return; }
    if (!old.sets.some((s) => s.done || setHasValue(s))) { doReplace(newEx, false); return; }
    setAddModal(null);
    setReplaceAsk({ newEx });
  }
  function cancelReplace() { setReplaceAsk(null); closeAdd(); }
  // keep=true leva peso, reps, obs. e "feito" para o novo exercício; o histórico segue o nome,
  // então essas cargas passam a valer para o exercício certo na próxima vez.
  function doReplace(newEx, keep) {
    const ei = replaceIdx;
    const old = session.exercises[ei];
    const n = old.sets.length;
    const sets = Array.from({ length: n }, (_, i) => {
      const ph = newEx.sets[Math.min(i, newEx.sets.length - 1)] || {};
      const o = old.sets[i];
      return {
        setNumber: i + 1,
        weight: keep ? o.weight : '', reps: keep ? o.reps : '', notes: keep ? o.notes : '', done: keep ? !!o.done : false,
        weightPlaceholder: ph.weightPlaceholder ?? '', repsPlaceholder: ph.repsPlaceholder ?? '', notesPlaceholder: ph.notesPlaceholder ?? '',
      };
    });
    const next = structuredClone(session);
    next.exercises[ei] = {
      ...newEx,
      sets,
      completed: n > 0 && sets.every((s) => s.done),
      groupId: old.groupId,
      replacedFrom: old.replacedFrom || old.exerciseId, // id do exercício da ficha que ele substitui
      plannedSummary: newEx.sets.length === n ? newEx.plannedSummary : '',
    };
    persist(next);
    setReplaceAsk(null);
    closeAdd();
    toast('Trocado: ' + old.name + ' → ' + newEx.name, '', {
      label: 'Desfazer',
      onClick: () => {
        const cur = structuredClone(loadActiveSession() || next);
        const idx = cur.exercises.findIndex((e) => e.exerciseId === newEx.exerciseId);
        if (idx >= 0) { cur.exercises[idx] = old; persist(cur); }
      },
    });
  }

  // Diferenças entre o que foi feito e a ficha de origem (aparecem no Finalizar)
  async function loadSync(sess) {
    setSync(null); setSyncApply(false);
    if (!sess.workoutId) return;
    const { data: w } = await supabase.from('workouts').select('id,name,exercises,coach_id').eq('id', sess.workoutId).maybeSingle();
    if (!w || w.coach_id) return; // ficha de professor: quem prescreve é ele
    const changes = diffWorkout(w.exercises, sess.exercises);
    if (changes.length) setSync({ workout: w, changes });
  }
  function startAdd(kind) {
    if (kind === 'cardio') { setAddModal('cardio'); return; }
    setAddKind(kind); setPicked([]); setAddModal('pick');
  }

  function commitExercises(list, isBiset) {
    const next = structuredClone(session);
    const groupId = isBiset ? uid() : undefined;
    list.forEach((ex) => next.exercises.push(isBiset ? { ...ex, groupId } : ex));
    persist(next);
    setOpenIdx(groupBlocks(next.exercises).length - 1);
    closeAdd();
    setAdhoc({ name: '', muscleGroup: MUSCLE_GROUPS[0], sets: 3, reps: 10 });
    toast(isBiset ? 'Bi-set adicionado.' : 'Exercício adicionado.', 'success');
  }
  function pickLibrary(e) {
    if (addKind === 'replace') { askReplace(buildLibraryEx(e)); return; }
    if (addKind === 'simple') { commitExercises([buildLibraryEx(e)], false); return; }
    const key = normName(e.name);
    setPicked((p) => (p.some((x) => normName(x.name) === key) ? p.filter((x) => normName(x.name) !== key) : p.length < 2 ? [...p, buildLibraryEx(e)] : p));
  }
  function pickAdhoc() {
    if (!adhoc.name.trim()) { toast('Dê um nome ao exercício.', 'error'); return; }
    if (addKind === 'replace') { askReplace(buildAdhocEx(session.exercises[replaceIdx]?.sets.length || 1)); return; }
    if (addKind === 'simple') { commitExercises([buildAdhocEx()], false); return; }
    if (picked.length >= 2) { toast('Bi-set cheio. Remova um para trocar.', 'error'); return; }
    setPicked((p) => [...p, buildAdhocEx()]);
    setAdhoc({ name: '', muscleGroup: MUSCLE_GROUPS[0], sets: 3, reps: 10 });
  }

  // Descarta a sessão em andamento sem gravar nada no histórico
  async function cancelSession() {
    const registered = session.exercises.some((ex) => ex.sets.some((x) => x.done || parseFloat(x.minutes) > 0 || (x.weight !== '' && x.weight != null) || (x.reps !== '' && x.reps != null)));
    const ok = await confirmDialog({
      title: 'Cancelar este treino?',
      message: registered
        ? 'O que você registrou será perdido.'
        : 'O treino em andamento será descartado.',
      confirmLabel: 'Cancelar treino',
      cancelLabel: 'Continuar',
    });
    if (!ok) return;
    createdWorkoutRef.current = null;
    clearActiveSession();
    toast('Treino cancelado.');
    router.push('/dashboard');
  }

  // Antes de abrir o fechamento: avisa sobre exercícios sem reps/tempo ou não marcados como feitos
  async function requestFinish(sess = session) {
    const problems = sess.exercises.filter((ex) => {
      const incomplete = isCardio(ex)
        ? ex.sets.some((x) => !(parseFloat(x.minutes) > 0))
        : ex.sets.some((x) => x.reps === '' || x.reps == null || Number(x.reps) === 0);
      return incomplete || !ex.sets.length || !ex.sets.every((x) => x.done);
    });
    if (problems.length) {
      const ok = await confirmDialog({
        title: 'Finalizar assim mesmo?',
        message: 'Alguns exercícios estão incompletos. Só séries com peso e reps contam no volume.',
        items: problems.map((p) => p.name),
        confirmLabel: 'Finalizar',
        cancelLabel: 'Voltar',
        tone: 'accent',
      });
      if (!ok) return;
    }
    setFinishModal(true);
    loadSync(sess);
  }

  async function finalize() {
    const wantsNewWorkout = !session.workoutId && finishForm.saveAsWorkout;
    const newWorkoutName = finishForm.workoutName.trim();
    if (wantsNewWorkout && !newWorkoutName) { toast('Dê um nome para a nova ficha.', 'error'); return; }

    setSaving(true);

    // Placeholders são só visuais: não vão para o histórico.
    const exercises = session.exercises.map((ex) => ({
      ...ex,
      sets: ex.sets.map(({ weightPlaceholder, repsPlaceholder, notesPlaceholder, ...set }) => set),
    }));

    let workoutId = session.workoutId;
    let workoutName = session.workoutName;

    // Treino livre salvo como ficha: séries, reps e cargas feitas viram o planejado.
    if (wantsNewWorkout) {
      if (!createdWorkoutRef.current) {
        const newWorkout = {
          name: newWorkoutName,
          category: 'Personalizada',
          description: '',
          exercises: session.exercises.map((ex) => ({
            id: uid(),
            name: ex.name,
            muscleGroup: ex.muscleGroup,
            groupId: ex.groupId,
            ...(isCardio(ex) ? { kind: 'cardio' } : {}),
            notes: '',
            plannedSets: isCardio(ex) ? ex.sets.map((s) => ({ minutes: parseFloat(s.minutes) || 20, intensity: s.intensity || 2, reps: '', weight: '' })) : ex.sets.map((s) => ({
              reps: s.reps !== '' && s.reps != null ? s.reps : (s.repsPlaceholder !== '' && s.repsPlaceholder != null ? s.repsPlaceholder : 10),
              weight: s.weight !== '' && s.weight != null ? s.weight : '',
            })),
          })),
        };
        const { data: created, error: wErr } = await supabase.from('workouts').insert(newWorkout).select('id').single();
        if (wErr || !created) {
          setSaving(false);
          toast('Erro ao criar a ficha: ' + (wErr?.message || 'tente de novo.'), 'error');
          return;
        }
        createdWorkoutRef.current = { id: created.id, name: newWorkoutName };
      }
      // se a sessão falhar logo abaixo e o usuário tentar de novo, reaproveita a ficha já criada
      workoutId = createdWorkoutRef.current.id;
      workoutName = createdWorkoutRef.current.name;
    }

    const endTime = new Date().toISOString();
    const payload = {
      workout_id: workoutId,
      workout_name: workoutName,
      gym_id: finishForm.gymId || null,
      start_time: session.startTime,
      end_time: endTime,
      duration_sec: Math.round((new Date(endTime) - new Date(session.startTime)) / 1000),
      overall_rating: parseInt(finishForm.rating) || null,
      energy_level: parseInt(finishForm.energy) || null,
      feeling: finishForm.feeling.trim(),
      notes: finishForm.notes.trim(),
      exercises,
      total_volume: calcSessionVolume(exercises),
    };
    // recordes são medidos contra as sessões anteriores, então vêm antes de gravar esta
    const records = await findNewRecords(supabase, exercises);
    const { error } = await supabase.from('sessions').insert(payload);
    setSaving(false);
    if (error) { toast('Erro ao salvar sessão: ' + error.message, 'error'); return; }
    createdWorkoutRef.current = null;
    clearActiveSession();
    refreshMyStats(supabase); // atualiza recordes do perfil (se a pessoa tiver um)
    setFinishModal(false);
    toast('Treino registrado!', 'success');
    if (sync && syncApply && session.workoutId) {
      const prev = sync.workout.exercises;
      const wid = session.workoutId;
      const { error: uErr } = await supabase.from('workouts').update({ exercises: applySessionToWorkout(prev, session.exercises), updated_at: new Date().toISOString() }).eq('id', wid);
      if (uErr) toast('Treino salvo, mas não consegui atualizar a ficha: ' + uErr.message, 'error');
      else {
        toast('Ficha atualizada.', 'success', {
          label: 'Desfazer',
          onClick: async () => {
            const { error: rErr } = await supabase.from('workouts').update({ exercises: prev, updated_at: new Date().toISOString() }).eq('id', wid);
            if (rErr) toast('Não consegui desfazer: ' + rErr.message, 'error'); else toast('Ficha restaurada.');
          },
        });
      }
    }
    const volume = calcSessionVolume(exercises);
    const cardioMin = Math.round(exercises.filter(isCardio).reduce((t, ex) => t + ex.sets.reduce((a, x) => a + (parseFloat(x.minutes) || 0), 0), 0));
    if (volume > 0 || cardioMin > 0) {
      const hasValue = (x) => (x.weight !== '' && x.weight != null) || (x.reps !== '' && x.reps != null);
      setCelebration({
        volume,
        cardioMin,
        records,
        durationSec: payload.duration_sec,
        sets: exercises.reduce((t, ex) => t + ex.sets.filter(hasValue).length, 0),
        exercises: exercises.filter((ex) => (isCardio(ex) ? ex.sets.some((x) => parseFloat(x.minutes) > 0) : ex.sets.some(hasValue))).length,
      });
    } else {
      router.push('/dashboard');
    }
  }

  if (session === undefined) return <div className="empty">Carregando...</div>;

  if (!session) {
    return (
      <div className="empty">
        <div className="big"><Icon name="dumbbell" size={38} /></div>Nenhum treino em andamento.
        <div style={{ marginTop: 14 }}><button className="btn btn-primary" onClick={() => router.push('/dashboard')}>Início</button></div>
      </div>
    );
  }

  const inSessionNames = new Set(session.exercises.map((e) => normName(e.name)));

  // agrupa exercícios vizinhos com o mesmo groupId (bi-set); a lista continua plana
  const blocks = groupBlocks(session.exercises);
  const hasHint = (x) => (x.weightPlaceholder !== '' && x.weightPlaceholder != null) || (x.repsPlaceholder !== '' && x.repsPlaceholder != null) || !!x.notesPlaceholder;

  const firstPending = blocks.findIndex((b) => !blockDone(session, b));
  const openBlk = openIdx == null || openIdx >= blocks.length ? firstPending : openIdx;
  const collapseBtn = (
    <button className="ex-collapse" aria-label="Recolher" title="Recolher" onClick={() => setOpenIdx(-1)}><Icon name="up" size={18} /></button>
  );

  // linha compacta de um bloco recolhido
  function renderCollapsed(blk, bi) {
    const exs = blk.idxs.map((i) => session.exercises[i]);
    const done = blockDone(session, blk);
    const bis = exs.length > 1;
    const sub = exs.map((e) => {
      const line = exerciseLine(e);
      return line === 'sem séries registradas' || line === 'sem registro' ? (isCardio(e) ? 'Cardio' : (e.plannedSummary || e.sets.length + ' séries')) : line;
    }).join(bis ? '  |  ' : '');
    return (
      <button key={blk.key} id={'blk-' + bi} className={'ex-collapsed' + (done ? ' done' : '')} onClick={() => setOpenIdx(bi)}>
        <span className="ex-mark">{done ? <Icon name="check" size={16} /> : bi + 1}</span>
        <span className="ex-sum">
          <strong>{bis ? exs.map((e) => e.name).join(' + ') : exs[0].name}</strong>
          <small>{bis ? 'Bi-set · ' : ''}{sub}</small>
        </span>
        <Icon name="down" size={18} />
      </button>
    );
  }

  function renderCardio(ex, ei) {
    const set = ex.sets[0] || {};
    const allDone = ex.sets.length > 0 && ex.sets.every((x) => x.done);
    return (
      <div className={'ex-card cardio' + (allDone ? ' done' : '')} key={ei}>
        {collapseBtn}
        <div className="head">
          <div className="ex-title">
            <strong><Icon name="activity" size={15} /> {ex.name}</strong>
            <div className="planned">Cardio{ex.plannedSummary ? ' · planejado ' + ex.plannedSummary : ''}</div>
          </div>
          <div className="ex-actions">
            <button className={'btn btn-sm done-all' + (allDone ? ' on' : '')} onClick={() => toggleExerciseDone(ei)}>
              <Icon name="check" size={14} /> Feito
            </button>
            <MoreMenu items={[{ label: 'Remover exercício', icon: 'trash', danger: true, onClick: () => removeExerciseFromSession(ei) }]} />
          </div>
        </div>
        <div className="cardio-fields">
          <div className="field" style={{ margin: 0 }}><label>Tempo (min)</label><input type="number" min="0" value={set.minutes} onChange={(e) => updateSet(ei, 0, 'minutes', e.target.value)} /></div>
          <div className="field" style={{ margin: 0 }}>
            <label>Intensidade</label>
            <div className="intensity">
              {INTENSITIES.map((it) => (
                <button key={it.v} type="button" className={'int-chip' + (Number(set.intensity) === it.v ? ' on' : '')} onClick={() => updateSet(ei, 0, 'intensity', String(it.v))}>{it.label}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderExercise(ex, ei) {
    if (isCardio(ex)) return renderCardio(ex, ei);
    const allDone = ex.sets.length > 0 && ex.sets.every((x) => x.done);
    const doneCount = ex.sets.filter((x) => x.done).length;
    return (
      <div className={'ex-card' + (allDone ? ' done' : '')} key={ei}>
        {collapseBtn}
        <div className="head">
          <div className="ex-title">
            <strong>{ex.name}</strong>
            <div className="planned">{ex.muscleGroup}{ex.plannedSummary ? ' · planejado ' + ex.plannedSummary : ''}</div>
          </div>
          <div className="ex-actions">
            {ex.sets.some(hasHint) && (
              <button className="btn btn-sm" title="Preencher tudo com os valores da última vez" onClick={() => fillAllSetsFromPlaceholder(ei)}>Anteriores</button>
            )}
            <button className={'btn btn-sm done-all' + (allDone ? ' on' : '')} title="Marcar todas as séries como feitas" onClick={() => toggleExerciseDone(ei)}>
              <Icon name="check" size={14} /> Feito{!allDone && doneCount > 0 ? ' (' + doneCount + '/' + ex.sets.length + ')' : ''}
            </button>
            <MoreMenu items={[
              { label: 'Substituir exercício', icon: 'swap', onClick: () => startReplace(ei) },
              { label: 'Descanso: ' + restText(restFor(ex)), icon: 'clock', onClick: () => setRestCfg({ key: restKey(ex), name: ex.name }) },
              ...(ex.sets.length > 1 ? [{ label: 'Remover última série', icon: 'minus', onClick: () => removeSet(ei) }] : []),
              { label: 'Remover exercício', icon: 'trash', danger: true, onClick: () => removeExerciseFromSession(ei) },
            ]} />
          </div>
        </div>
        <div className="set-row set-head"><span>#</span><span>Peso (kg)</span><span>Reps</span><span>Obs.</span><span></span></div>
        {ex.sets.map((set, si) => (
          <div className={'set-row' + (set.done ? ' set-done' : '')} key={si}>
            <span>{set.setNumber}</span>
            <input type="number" step="0.5" value={set.weight} placeholder={set.weightPlaceholder !== '' && set.weightPlaceholder != null ? String(set.weightPlaceholder) : ''} onChange={(e) => updateSet(ei, si, 'weight', e.target.value)} />
            <input type="number" value={set.reps} placeholder={set.repsPlaceholder !== '' && set.repsPlaceholder != null ? String(set.repsPlaceholder) : ''} onChange={(e) => updateSet(ei, si, 'reps', e.target.value)} />
            <input type="text" value={set.notes} placeholder={set.notesPlaceholder || ''} onChange={(e) => updateSet(ei, si, 'notes', e.target.value)} />
            <button className={'set-check' + (set.done ? ' on' : '')} aria-pressed={!!set.done} aria-label={set.done ? 'Série feita (toque para desmarcar)' : 'Marcar série como feita'} onClick={() => toggleSetDone(ei, si)}>
              <Icon name="check" size={16} />
            </button>
          </div>
        ))}
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn btn-sm" onClick={() => addSet(ei)}>+ Série</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="card timer-box" ref={headRef} style={{ marginBottom: 16 }}>
        <div className="faint">{session.workoutName}</div>
        <div className="t"><Digits value={fmtDuration(elapsed)} /></div>
        <div className="session-actions">
          <button className="btn icon-only" title="Adicionar exercício" aria-label="Adicionar exercício" onClick={() => setAddModal('type')}><Icon name="plus" size={20} /></button>
          <button className="btn btn-finish" onClick={() => requestFinish()}>Finalizar</button>
          <button className="btn btn-danger icon-only" title="Cancelar treino" aria-label="Cancelar treino" onClick={cancelSession}><Icon name="trash" /></button>
        </div>
      </div>

      {!session.exercises.length ? (
        <div className="empty"><div className="big"><Icon name="dumbbell" size={38} /></div>Nenhum exercício ainda.</div>
      ) : (
        blocks.map((blk, bi) => bi !== openBlk ? renderCollapsed(blk, bi) : blk.idxs.length > 1 ? (
          <div id={'blk-' + bi} className="blk-open" key={blk.key}>
            <Biset>
              {blk.idxs.map((ei) => renderExercise(session.exercises[ei], ei))}
            </Biset>
          </div>
        ) : <div id={'blk-' + bi} className="blk-open" key={blk.key}>{renderExercise(session.exercises[blk.idxs[0]], blk.idxs[0])}</div>)
      )}

      {restEnd && (
        <div className="rest-chip" role="timer" aria-label="Descanso">
          <span className="rest-label">Descanso</span>
          <button className="rest-time" aria-label="Ajustar o descanso" onClick={() => restWho && setRestCfg(restWho)}><Digits value={fmtDuration(restLeft)} /></button>
          <button className="btn btn-sm" onClick={() => setRestEnd((e) => e - 15000)}>−15</button>
          <button className="btn btn-sm" onClick={() => setRestEnd((e) => e + 15000)}>+15</button>
          <button className="icon-btn" aria-label="Pular descanso" onClick={() => setRestEnd(null)}><Icon name="x" /></button>
        </div>
      )}

      {restCfg && (() => {
        const cur = restBy[restCfg.key] ?? REST_DEFAULT;
        return (
          <Modal onClose={() => setRestCfg(null)}>
            <div className="modal-head"><h2>Descanso</h2><button className="icon-btn" onClick={() => setRestCfg(null)} aria-label="Fechar"><Icon name="x" /></button></div>
            <p className="faint">{restCfg.name}. Fica salvo para os próximos treinos.</p>
            <div className="rest-options">
              {REST_OPTIONS.map(([v, t]) => (
                <button key={v} className={'int-chip' + (cur === v ? ' on' : '')} onClick={() => chooseRest(restCfg, v)}>{t}</button>
              ))}
            </div>
          </Modal>
        );
      })()}

      {addModal === 'type' && (
        <Modal onClose={closeAdd}>
          <div className="modal-head"><h2>Adicionar exercício</h2><button className="icon-btn" onClick={closeAdd} aria-label="Fechar"><Icon name="x" /></button></div>
          <p className="faint">O que vamos adicionar?</p>
          <div className="grid" style={{ gap: 10 }}>
            <button className="list-item type-choice" onClick={() => startAdd('simple')}>
              <Icon name="dumbbell" size={22} />
              <div className="main"><h3>Simples</h3><div className="faint">Um exercício, séries normais.</div></div>
            </button>
            <button className="list-item type-choice" onClick={() => startAdd('biset')}>
              <Icon name="link" size={22} />
              <div className="main"><h3>Bi-set</h3><div className="faint">Dois seguidos, sem pausa.</div></div>
            </button>
            <button className="list-item type-choice" onClick={() => startAdd('cardio')}>
              <Icon name="activity" size={22} />
              <div className="main"><h3>Cardio</h3><div className="faint">Tempo e intensidade, sem séries.</div></div>
            </button>
          </div>
        </Modal>
      )}

      {addModal === 'cardio' && (
        <Modal onClose={closeAdd}>
          <div className="modal-head">
            <button className="icon-btn" onClick={() => setAddModal('type')} aria-label="Voltar"><Icon name="back" /></button>
            <h2>Adicionar cardio</h2>
            <button className="icon-btn" onClick={closeAdd} aria-label="Fechar"><Icon name="x" /></button>
          </div>
          <div className="field"><label>Nome</label><input value={cardioDraft.name} onChange={(e) => setCardioDraft({ ...cardioDraft, name: e.target.value })} placeholder="Ex: Esteira" /></div>
          <div className="preset-row">{CARDIO_PRESETS.map((n) => <button key={n} type="button" onClick={() => setCardioDraft({ ...cardioDraft, name: n })}>{n}</button>)}</div>
          <div className="field"><label>Tempo (min)</label><input type="number" min="1" value={cardioDraft.minutes} onChange={(e) => setCardioDraft({ ...cardioDraft, minutes: e.target.value })} /></div>
          <div className="field">
            <label>Intensidade</label>
            <div className="intensity">
              {INTENSITIES.map((it) => <button key={it.v} type="button" className={'int-chip' + (cardioDraft.intensity === it.v ? ' on' : '')} onClick={() => setCardioDraft({ ...cardioDraft, intensity: it.v })}>{it.label}</button>)}
            </div>
          </div>
          <button className="btn btn-primary btn-block" onClick={commitCardio}>Adicionar</button>
        </Modal>
      )}

      {addModal === 'pick' && (
        <Modal onClose={closeAdd}>
          <div className="modal-head">
            <button className="icon-btn" onClick={() => { if (addKind === 'replace') { closeAdd(); return; } setPicked([]); setAddModal('type'); }} aria-label="Voltar"><Icon name="back" /></button>
            <h2>{addKind === 'biset' ? 'Montar bi-set' : addKind === 'replace' ? 'Substituir exercício' : 'Adicionar exercício'}</h2>
            <button className="icon-btn" onClick={closeAdd} aria-label="Fechar"><Icon name="x" /></button>
          </div>
          <p className="faint">{addKind === 'biset' ? 'Escolha 2 exercícios.' : addKind === 'replace' ? 'No lugar de ' + (session.exercises[replaceIdx]?.name || '') + '. Escolha um da lista ou crie um avulso.' : 'Pegue de outra ficha ou crie um avulso, só para este treino.'}</p>
          {addKind === 'biset' && (
            <div className="biset-picked">
              {[0, 1].map((i) => (
                <div key={i} className={'chip' + (picked[i] ? ' on' : '')}>
                  <span className="n">{i + 1}</span>{picked[i] ? picked[i].name : 'escolha o ' + (i === 0 ? 'primeiro' : 'segundo')}
                  {picked[i] && <button aria-label="Remover" onClick={() => setPicked((p) => p.filter((_, j) => j !== i))}><Icon name="x" size={12} /></button>}
                </div>
              ))}
            </div>
          )}
          <div className="grid" style={{ gap: 8, maxHeight: 260, overflowY: 'auto', marginBottom: 14 }}>
            {library.length ? library.map((e) => {
              const key = normName(e.name);
              const already = inSessionNames.has(key);
              const sel = picked.some((x) => normName(x.name) === key);
              return (
                <div key={e.key || e.id} className={'list-item' + (sel ? ' selected' : '')} style={{ cursor: already ? 'default' : 'pointer', opacity: already ? 0.45 : 1 }} onClick={() => !already && pickLibrary(e)}>
                  <div className="main"><h3>{e.name}</h3><div className="faint">{e.muscleGroup}{e.fromHistory ? ' · avulso de treino anterior' : ''}</div></div>
                  {already ? <span className="tag">já na sessão</span> : sel ? <Icon name="check" size={16} /> : <Icon name="plus" size={16} />}
                </div>
              );
            }) : <div className="faint">Nenhum exercício nas fichas ainda.</div>}
          </div>
          <h3 style={{ fontSize: 15, fontFamily: 'var(--font-body)', fontWeight: 700, margin: '0 0 8px' }}>Ou criar um avulso</h3>
          <div className="field"><label>Nome</label><input value={adhoc.name} onChange={(e) => setAdhoc({ ...adhoc, name: e.target.value })} placeholder="Ex: Crucifixo inverso" /></div>
          <div className="field">
            <label>Grupo muscular</label>
            <select value={adhoc.muscleGroup} onChange={(e) => setAdhoc({ ...adhoc, muscleGroup: e.target.value })}>
              {MUSCLE_GROUPS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div className="grid grid-2">
            {addKind !== 'replace' && <div className="field"><label>Séries</label><input type="number" min="1" value={adhoc.sets} onChange={(e) => setAdhoc({ ...adhoc, sets: e.target.value })} /></div>}
            <div className="field"><label>Repetições</label><input type="number" min="1" value={adhoc.reps} onChange={(e) => setAdhoc({ ...adhoc, reps: e.target.value })} /></div>
          </div>
          <button className={'btn btn-block' + (addKind === 'biset' ? '' : ' btn-primary')} onClick={pickAdhoc}>{addKind === 'biset' ? 'Usar este avulso no bi-set' : addKind === 'replace' ? 'Usar este avulso' : 'Adicionar avulso à sessão'}</button>
          {addKind === 'biset' && (
            <button className="btn btn-primary btn-block" style={{ marginTop: 10 }} disabled={picked.length !== 2} onClick={() => commitExercises(picked, true)}>
              {picked.length === 2 ? 'Criar bi-set' : 'Escolha 2 exercícios (' + picked.length + '/2)'}
            </button>
          )}
        </Modal>
      )}

      {replaceAsk && (() => {
        const old = session.exercises[replaceIdx];
        const nw = replaceAsk.newEx;
        return (
          <Modal onClose={cancelReplace}>
            <div className="modal-head"><h2>Manter as cargas?</h2><button className="icon-btn" onClick={cancelReplace} aria-label="Fechar"><Icon name="x" /></button></div>
            <p className="faint">Você já lançou séries em <b>{old?.name}</b>. Levar peso e reps para <b>{nw.name}</b>?</p>
            <button className="btn btn-primary btn-block" onClick={() => doReplace(nw, true)}>Manter cargas</button>
            <p className="faint" style={{ margin: '6px 0 12px', fontSize: 12 }}>Elas entram no histórico de {nw.name}.</p>
            <button className="btn btn-block" onClick={() => doReplace(nw, false)}>Começar do zero</button>
            <button className="btn btn-block" style={{ marginTop: 10 }} onClick={cancelReplace}>Cancelar</button>
          </Modal>
        );
      })()}

      {finishModal && (
        <Modal onClose={() => setFinishModal(false)}>
          <div className="modal-head"><h2>Finalizar treino</h2><button className="icon-btn" onClick={() => setFinishModal(false)} aria-label="Fechar"><Icon name="x" /></button></div>
          <div className="field"><label>Nota geral da sessão (1–10)</label><input type="number" min="1" max="10" value={finishForm.rating} onChange={(e) => setFinishForm({ ...finishForm, rating: e.target.value })} /></div>
          <div className="field">
            <label>Nível de energia (1–10)</label>
            <input type="range" min="1" max="10" value={finishForm.energy} onChange={(e) => setFinishForm({ ...finishForm, energy: e.target.value })} />
            <div className="faint" style={{ textAlign: 'center' }}>Valor: {finishForm.energy}</div>
          </div>
          <div className="field"><label>Como você estava se sentindo?</label><textarea value={finishForm.feeling} onChange={(e) => setFinishForm({ ...finishForm, feeling: e.target.value })} placeholder="Ex: disposto, um pouco cansado..." /></div>
          <div className="field">
            <label>Academia</label>
            <select value={finishForm.gymId} onChange={(e) => setFinishForm({ ...finishForm, gymId: e.target.value })}>
              <option value="">— nenhuma —</option>
              {gyms.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div className="field"><label>Observações gerais</label><textarea value={finishForm.notes} onChange={(e) => setFinishForm({ ...finishForm, notes: e.target.value })} /></div>
          {sync && (
            <div className="field sync-box">
              <label>Diferenças da ficha “{sync.workout.name}”</label>
              <ul className="sync-list">
                {sync.changes.slice(0, 6).map((c, i) => <li key={i}>{describeChange(c)}</li>)}
                {sync.changes.length > 6 && <li>e mais {sync.changes.length - 6}</li>}
              </ul>
              <div className="sync-choice">
                <button type="button" className="btn" aria-pressed={!syncApply} onClick={() => setSyncApply(false)}>Manter ficha</button>
                <button type="button" className="btn" aria-pressed={syncApply} onClick={() => setSyncApply(true)}>Atualizar ficha</button>
              </div>
            </div>
          )}
          {!session.workoutId && session.exercises.length > 0 && (
            <div className="field">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, textTransform: 'none', fontSize: 14 }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={finishForm.saveAsWorkout} onChange={(e) => setFinishForm({ ...finishForm, saveAsWorkout: e.target.checked })} />
                Salvar este treino como ficha nova
              </label>
              {finishForm.saveAsWorkout && (
                <input style={{ marginTop: 8 }} value={finishForm.workoutName} onChange={(e) => setFinishForm({ ...finishForm, workoutName: e.target.value })} placeholder="Nome da ficha (ex: Treino A – Peito)" />
              )}
            </div>
          )}
          <button className="btn btn-primary btn-block" disabled={saving} onClick={finalize}>{saving ? 'Salvando...' : 'Salvar'}</button>
        </Modal>
      )}
      <div className={'session-pill' + (pill ? ' show' : '')} style={{ top: topOff }} role="toolbar" aria-label="Controles do treino" aria-hidden={!pill}>
        <div className="sp-info"><span className="sp-name">{session.workoutName}</span><Digits value={fmtDuration(elapsed)} /></div>
        <button className="sp-btn" tabIndex={pill ? 0 : -1} title="Adicionar exercício" aria-label="Adicionar exercício" onClick={() => setAddModal('type')}><Icon name="plus" size={18} /></button>
        <button className="sp-btn ok" tabIndex={pill ? 0 : -1} title="Finalizar treino" aria-label="Finalizar treino" onClick={() => requestFinish()}><Icon name="check" size={18} /></button>
        <button className="sp-btn bad" tabIndex={pill ? 0 : -1} title="Cancelar treino" aria-label="Cancelar treino" onClick={cancelSession}><Icon name="trash" size={18} /></button>
      </div>
      {celebration && <CelebrationCard data={celebration} onClose={() => router.push('/dashboard')} />}
    </div>
  );
}
