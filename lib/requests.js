// Pedidos para seguir (perfil privado).
import { basicProfiles } from '@/lib/people';

export async function countRequests(supabase) {
  const { data } = await supabase.auth.getSession();
  const me = data?.session?.user?.id;
  if (!me) return 0;
  const { count } = await supabase.from('follows').select('follower_id', { count: 'exact', head: true })
    .eq('followee_id', me).eq('status', 'pending');
  return count || 0;
}

export async function loadRequests(supabase) {
  const { data } = await supabase.auth.getSession();
  const me = data?.session?.user?.id;
  if (!me) return [];
  const { data: rows } = await supabase.from('follows').select('follower_id, created_at')
    .eq('followee_id', me).eq('status', 'pending').order('created_at', { ascending: false });
  if (!rows?.length) return [];
  const ps = await basicProfiles(supabase, rows.map((r) => r.follower_id));
  const byId = new Map(ps.map((p) => [p.user_id, p]));
  return rows.map((r) => ({ ...r, who: byId.get(r.follower_id) || { user_id: r.follower_id, display_name: 'Alguém', username: '', avatar_url: null } }));
}

export const acceptRequest = (supabase, followerId, meId) =>
  supabase.from('follows').update({ status: 'accepted' }).eq('follower_id', followerId).eq('followee_id', meId);
export const declineRequest = (supabase, followerId, meId) =>
  supabase.from('follows').delete().eq('follower_id', followerId).eq('followee_id', meId).eq('status', 'pending');
