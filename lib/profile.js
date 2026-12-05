// Utilidades de perfil: validação, foto (redimensiona e envia) e estatísticas.

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export function cleanUsername(v) {
  return String(v || '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '').slice(0, 20);
}

export function fmtKg(v) {
  const n = Number(v) || 0;
  return (Math.round(n * 10) / 10).toLocaleString('pt-BR') + ' kg';
}

// Volume em formato curto para caber nos cartões: 312,5 t / 850 kg.
export function fmtVolume(v) {
  const n = Number(v) || 0;
  if (n >= 1000) return (Math.round(n / 100) / 10).toLocaleString('pt-BR') + ' t';
  return Math.round(n).toLocaleString('pt-BR') + ' kg';
}

export function lastTrainedText(iso) {
  if (!iso) return 'Ainda não treinou';
  // dias de calendário (no fuso do aparelho), contados pelo dia em que o treino começou
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((dayStart(new Date()) - dayStart(new Date(iso))) / 86400000);
  if (days <= 0) return 'Treinou hoje';
  if (days === 1) return 'Treinou ontem';
  return `Treinou há ${days} dias`;
}

// Recorta no centro, reduz para 256x256 e converte em JPEG (fica com ~20 KB).
export function resizeImage(file, size = 256) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) { reject(new Error('Escolha um arquivo de imagem.')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Não consegui processar a imagem.'))), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não consegui abrir essa imagem.')); };
    img.src = url;
  });
}

// Envia a foto para a pasta da própria pessoa e devolve a URL pública.
// Nome novo a cada envio evita foto antiga presa no cache.
export async function uploadAvatar(supabase, userId, blob) {
  const path = `${userId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

// Apaga as fotos antigas da pasta, mantendo só a atual (se houver).
export async function cleanOldAvatars(supabase, userId, keepUrl) {
  try {
    const { data } = await supabase.storage.from('avatars').list(userId);
    const old = (data || []).filter((f) => !keepUrl || !keepUrl.endsWith('/' + f.name)).map((f) => `${userId}/${f.name}`);
    if (old.length) await supabase.storage.from('avatars').remove(old);
  } catch { /* limpeza é só higiene: falhar não atrapalha */ }
}

// Pede ao banco para recalcular treinos, volume e PRs do perfil. Sem perfil, não faz nada.
export async function refreshMyStats(supabase) {
  try { await supabase.rpc('refresh_my_stats'); } catch { /* silencioso */ }
}
