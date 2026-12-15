// Dados básicos (nome, @, foto, cor) de várias pessoas. Funciona também para perfis privados.
export async function basicProfiles(supabase, ids) {
  const list = [...new Set((ids || []).filter(Boolean))];
  if (!list.length) return [];
  const { data } = await supabase.rpc('profiles_basic', { p_ids: list });
  return data || [];
}
