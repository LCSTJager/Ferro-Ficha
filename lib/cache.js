// Cache "mostra o que já tem e atualiza por baixo": ao voltar numa página, o conteúdo
// anterior aparece na hora e os dados novos entram quando chegam.
// Vive em memória (troca de aba) e é copiado no aparelho (abrir o app), por usuário.
const store = new Map();
const LS_KEY = 'ferroficha_cache_v1';
const MAX_KEY = 250000;   // chaves maiores que isso (ex.: histórico inteiro) ficam só na memória
const MAX_TOTAL = 900000; // abaixo do limite de ~5 MB do localStorage
let owner = null;
let timer = null;

export const peek = (key) => store.get(key);

export const put = (key, value) => {
  store.set(key, value);
  if (!owner || typeof window === 'undefined') return;
  clearTimeout(timer);
  timer = setTimeout(save, 400);
};

function save() {
  try {
    const data = {};
    let total = 0;
    store.forEach((v, k) => {
      const s = JSON.stringify(v);
      if (s.length <= MAX_KEY && total + s.length <= MAX_TOTAL) { data[k] = v; total += s.length; }
    });
    localStorage.setItem(LS_KEY, JSON.stringify({ uid: owner, data }));
  } catch { /* cota cheia ou modo privado: segue só com a memória */ }
}

// Chamado uma vez ao abrir o app: traz a cópia do aparelho se for do mesmo usuário.
export function hydrateCache(uid) {
  owner = uid || null;
  try {
    const raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (raw && raw.uid === uid) Object.entries(raw.data || {}).forEach(([k, v]) => { if (!store.has(k)) store.set(k, v); });
    else if (raw) localStorage.removeItem(LS_KEY); // outro usuário: nunca mostrar dados alheios
  } catch { /* cópia corrompida: ignora */ }
}

export function clearCache() { // chamado no logout
  store.clear();
  owner = null;
  clearTimeout(timer);
  try { localStorage.removeItem(LS_KEY); } catch { /* ignora */ }
}
