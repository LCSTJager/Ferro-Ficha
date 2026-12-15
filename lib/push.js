// Avisos push: detecção de plataforma, assinatura e sincronização com o Supabase.

export const isIOS = () => typeof navigator !== 'undefined'
  && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
export const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
export const isMobile = () => isIOS() || isAndroid();
export const isStandalone = () => typeof window !== 'undefined'
  && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);
// WhatsApp, Instagram etc.: não dá para instalar a partir deles
export const inAppBrowser = () => typeof navigator !== 'undefined' && /FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|TikTok/i.test(navigator.userAgent);

export const pushSupported = () => typeof window !== 'undefined'
  && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function currentSub() {
  const reg = await navigator.serviceWorker.getRegistration('/');
  return reg ? reg.pushManager.getSubscription() : null;
}

/** 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on' */
export async function pushState() {
  if (isIOS() && !isStandalone()) return 'needs-install'; // no iPhone, push só funciona com o app instalado
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted' && await currentSub()) return 'on';
  return 'off';
}

async function subscribeAndSave(supabase) {
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  const { data: key, error } = await supabase.rpc('push_public_key');
  if (error || !key) throw new Error('sem chave');
  let sub = await reg.pushManager.getSubscription();
  // chave do servidor mudou: assinatura antiga não serve mais
  if (sub && sub.options?.applicationServerKey) {
    const cur = new Uint8Array(sub.options.applicationServerKey);
    const want = keyToBytes(key);
    if (cur.length !== want.length || cur.some((v, i) => v !== want[i])) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key) });
  const j = sub.toJSON();
  const { error: e2 } = await supabase.rpc('push_subscribe', {
    p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_ua: navigator.userAgent,
  });
  if (e2) throw e2;
}

/** Chamar direto de um clique (o navegador exige). Devolve o novo estado. */
export async function enablePush(supabase) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  await subscribeAndSave(supabase);
  return 'on';
}

export async function disablePush(supabase) {
  const sub = await currentSub();
  if (sub) {
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    await supabase.rpc('push_unsubscribe', { p_endpoint: endpoint });
  }
  return 'off';
}

/** Ao abrir o app: renova a assinatura (o iOS às vezes a derruba) e amarra o aparelho à conta atual. */
export async function syncPush(supabase) {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return;
    await subscribeAndSave(supabase);
  } catch { /* silencioso */ }
}

export async function sendTestPush(supabase) {
  const { error } = await supabase.rpc('push_test');
  if (error) throw error;
}
