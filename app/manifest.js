// PWA: com display "standalone" o iPhone/Android abrem o app sem a interface do navegador.
export default function manifest() {
  return {
    name: 'Ferro & Ficha',
    short_name: 'Ferro & Ficha',
    description: 'Diário de treino de musculação.',
    lang: 'pt-BR',
    start_url: '/dashboard',
    scope: '/',
    id: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#14161A',
    theme_color: '#14161A',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
