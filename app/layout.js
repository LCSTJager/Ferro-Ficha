import './globals.css';
import './ux.css';
import './glass.css';
import './skins.css';
import SplashHider from '@/components/SplashHider';

export const metadata = {
  title: 'Ferro & Ficha',
  description: 'Seu diário de treino de musculação.',
  appleWebApp: { capable: true, title: 'Ferro & Ficha', statusBarStyle: 'black' },
  icons: {
    apple: '/apple-touch-icon.png',
    icon:
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cdefs%3E%3CradialGradient id='g' cx='35%25' cy='28%25' r='75%25'%3E%3Cstop offset='0%25' stop-color='%23ffd75e'/%3E%3Cstop offset='55%25' stop-color='%23F2B705'/%3E%3Cstop offset='100%25' stop-color='%237a5900'/%3E%3C/radialGradient%3E%3C/defs%3E%3Crect width='100' height='100' rx='22' fill='%2314161A'/%3E%3Ccircle cx='50' cy='50' r='38' fill='url(%23g)'/%3E%3Ccircle cx='50' cy='50' r='38' fill='none' stroke='%2314161A' stroke-width='5'/%3E%3Ccircle cx='50' cy='50' r='13' fill='%2314161A'/%3E%3C/svg%3E",
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover', // libera o uso de env(safe-area-inset-*) no iPhone
  themeColor: '#14161A',
};

const themeInitScript = `
(function(){
  try{
    var t = localStorage.getItem('ferroficha_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', t);
    var k = localStorage.getItem('ferroficha_skin'); if (k) document.documentElement.setAttribute('data-skin', k);
  }catch(e){}
})();
`;

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" data-theme="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {/* abertura: HTML + CSS puro, aparece antes do JavaScript carregar */}
        <div id="splash" className="splash" aria-hidden="true">
          <div className="splash-plate" />
          <div className="splash-word">Ferro &amp; Ficha</div>
        </div>
        <SplashHider />
        {children}
      </body>
    </html>
  );
}
