// Compartilhamento de fichas: o que sai (só nome, categoria e exercícios com
// séries/reps) e como o que chega é validado antes de virar uma ficha.
import { uid, MUSCLE_GROUPS } from '@/lib/utils';
import { CARDIO_GROUP, cleanCardioSet } from '@/lib/cardio';

const MAX_EXERCISES = 60;
const MAX_SETS = 20;

// O que vai no link: sem ids, sem cargas, sem histórico.
export function sanitizeForShare(exercises) {
  return (exercises || []).slice(0, MAX_EXERCISES).map((e) => ({
    name: String(e.name || '').slice(0, 120),
    muscleGroup: e.muscleGroup || '',
    notes: String(e.notes || '').slice(0, 300),
    ...(e.groupId ? { groupId: String(e.groupId).slice(0, 40) } : {}),
    ...(e.kind === 'cardio' ? { kind: 'cardio' } : {}),
    plannedSets: e.kind === 'cardio'
      ? [cleanCardioSet(e.plannedSets?.[0])]
      : (e.plannedSets || []).slice(0, MAX_SETS).map((s) => ({ reps: parseInt(s.reps) || 1, weight: '' })),
  }));
}

// O que chega é dado de terceiros: valida tipos e tamanhos e gera ids novos.
export function normalizeReceived(data) {
  const name = String(data?.name || '').trim().slice(0, 120);
  if (!name) return null;
  const groupMap = new Map(); // ids de bi-set de terceiros viram ids novos
  const exercises = (Array.isArray(data.exercises) ? data.exercises : []).slice(0, MAX_EXERCISES).map((e) => e?.kind === 'cardio' ? ({
    id: uid(),
    kind: 'cardio',
    name: String(e?.name || 'Cardio').trim().slice(0, 120),
    muscleGroup: CARDIO_GROUP,
    notes: String(e?.notes || '').slice(0, 300),
    plannedSets: [cleanCardioSet(Array.isArray(e?.plannedSets) ? e.plannedSets[0] : null)],
  }) : ({
    id: uid(),
    ...(e?.groupId ? { groupId: groupMap.get(String(e.groupId)) || (groupMap.set(String(e.groupId), uid()), groupMap.get(String(e.groupId))) } : {}),
    name: String(e?.name || 'Exercício').trim().slice(0, 120),
    muscleGroup: MUSCLE_GROUPS.includes(e?.muscleGroup) ? e.muscleGroup : MUSCLE_GROUPS[0],
    notes: String(e?.notes || '').slice(0, 300),
    plannedSets: (Array.isArray(e?.plannedSets) ? e.plannedSets : []).slice(0, MAX_SETS).map((s) => ({
      reps: Math.min(Math.max(parseInt(s?.reps) || 1, 1), 999),
      weight: '',
    })),
  }));
  return {
    name,
    category: String(data.category || 'Personalizada').trim().slice(0, 40) || 'Personalizada',
    description: String(data.description || '').slice(0, 300),
    exercises,
  };
}

export function shareUrl(code) {
  return `${window.location.origin}/compartilhado?c=${encodeURIComponent(code)}`;
}

// Aceita o link inteiro ou só o código.
export function extractCode(input) {
  const text = String(input || '').trim();
  if (!text) return '';
  try {
    const url = new URL(text);
    return (url.searchParams.get('c') || '').trim();
  } catch {
    return text.replace(/[^a-zA-Z0-9]/g, '');
  }
}
