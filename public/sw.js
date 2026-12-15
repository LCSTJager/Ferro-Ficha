// Service worker do Ferro & Ficha: só recebe push e trata o toque no aviso.
// (Sem cache de arquivos: o app continua sempre na versão mais nova.)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
  // o iOS exige mostrar um aviso a cada push, então sempre mostramos
  e.waitUntil(self.registration.showNotification(d.title || 'Ferro & Ficha', {
    body: d.body || '',
    icon: '/icon-192.png',
    tag: d.tag || undefined,
    data: { url: d.url || '/dashboard' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/dashboard';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin) {
        try { await c.focus(); if ('navigate' in c) await c.navigate(url); return; } catch { /* tenta abrir nova */ }
      }
    }
    await self.clients.openWindow(url);
  })());
});
