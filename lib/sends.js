// Envio de fichas entre amigos (quem você segue e te segue de volta).
import { sanitizeForShare } from '@/lib/share';

async function meId(supabase) {
  const { data } = await supabase.auth.getSession();
  return data?.session?.user?.id || null;
}

// Amigos = seguimento nos dois sentidos.
export async function loadFriends(supabase) {
  const me = await meId(supabase);
  if (!me) return [];
  const [out, inc] = await Promise.all([
    supabase.from('follows').select('followee_id').eq('follower_id', me),
    supabase.from('follows').select('follower_id').eq('followee_id', me),
  ]);
  const mine = new Set((out.data || []).map((r) => r.followee_id));
  const ids = (inc.data || []).map((r) => r.follower_id).filter((id) => mine.has(id));
  if (!ids.length) return [];
  const { data } = await supabase.from('profiles').select('user_id, username, display_name, avatar_url').in('user_id', ids);
  return (data || []).sort((a, b) => String(a.display_name).localeCompare(String(b.display_name), 'pt-BR'));
}

export async function sendWorkout(supabase, workout, recipientId) {
  return supabase.from('workout_sends').insert({
    recipient_id: recipientId,
    name: workout.name,
    category: workout.category || null,
    description: workout.description || '',
    exercises: sanitizeForShare(workout.exercises),
  });
}

// Fichas que chegaram e ainda esperam resposta, já com o nome de quem enviou.
export async function loadInbox(supabase) {
  const me = await meId(supabase);
  if (!me) return [];
  const { data, error } = await supabase.from('workout_sends').select('*')
    .eq('recipient_id', me).eq('status', 'pending').order('created_at', { ascending: false });
  if (error || !data?.length) return [];
  const ids = [...new Set(data.map((r) => r.sender_id))];
  const { data: ps } = await supabase.from('profiles').select('user_id, display_name, avatar_url').in('user_id', ids);
  const byId = new Map((ps || []).map((p) => [p.user_id, p]));
  return data.map((r) => ({ ...r, sender: byId.get(r.sender_id) || { display_name: 'Alguém', avatar_url: null } }));
}

export async function countInbox(supabase) {
  const me = await meId(supabase);
  if (!me) return 0;
  const { count } = await supabase.from('workout_sends').select('id', { count: 'exact', head: true })
    .eq('recipient_id', me).eq('status', 'pending');
  return count || 0;
}

export async function respond(supabase, id, status) {
  return supabase.from('workout_sends').update({ status, responded_at: new Date().toISOString() }).eq('id', id).eq('status', 'pending');
}

// Respostas às fichas que EU enviei (últimos 7 dias), com o nome de quem respondeu.
const SEEN_KEY = 'ferroficha_sends_seen';
export async function loadResponses(supabase) {
  const me = await meId(supabase);
  if (!me) return [];
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data, error } = await supabase.from('workout_sends').select('id, name, status, recipient_id, responded_at')
    .eq('sender_id', me).in('status', ['accepted', 'declined']).gte('responded_at', since)
    .order('responded_at', { ascending: false }).limit(20);
  if (error || !data?.length) return [];
  const ids = [...new Set(data.map((r) => r.recipient_id))];
  const { data: ps } = await supabase.from('profiles').select('user_id, display_name, avatar_url').in('user_id', ids);
  const byId = new Map((ps || []).map((p) => [p.user_id, p]));
  return data.map((r) => ({ ...r, who: byId.get(r.recipient_id) || { display_name: 'Alguém', avatar_url: null } }));
}

// Respostas que ainda não viraram aviso neste aparelho. Na primeira vez, parte de "agora".
export function newResponses(list) {
  let seen = null;
  try { seen = localStorage.getItem(SEEN_KEY); } catch {}
  if (!seen) { markResponsesSeen(); return []; }
  return list.filter((r) => r.responded_at > seen);
}
export function markResponsesSeen(list) {
  const latest = (list || []).reduce((m, r) => (r.responded_at > m ? r.responded_at : m), new Date().toISOString());
  try { localStorage.setItem(SEEN_KEY, latest); } catch {}
}
