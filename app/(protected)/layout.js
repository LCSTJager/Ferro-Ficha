'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { clearCache } from '@/lib/cache';
import { createClient } from '@/lib/supabase/client';
import Toaster from '@/components/Toaster';
import ConfirmHost from '@/components/ConfirmHost';
import { loadActiveSession, fmtDuration } from '@/lib/utils';
import Digits from '@/components/Digits';
// As 5 abas vêm junto com o app: trocar de aba não busca nada na rede
import DashboardPage from './dashboard/page';
import WorkoutsPage from './workouts/page';
import HistoryPage from './history/page';
import StatsPage from './stats/page';
import PerfilPage from './perfil/page';

const TAB_PAGES = {
  '/dashboard': DashboardPage,
  '/workouts': WorkoutsPage,
  '/history': HistoryPage,
  '/stats': StatsPage,
  '/perfil': PerfilPage,
};

// "also": outras rotas que deixam a aba marcada (Academias e Dados agora moram em Perfil)
const TABS = [
  { id: 'dashboard', href: '/dashboard', label: 'Início', icon: 'home' },
  { id: 'workouts', href: '/workouts', label: 'Treinos', icon: 'clipboard' },
  { id: 'history', href: '/history', label: 'Histórico', icon: 'clock' },
  { id: 'stats', href: '/stats', label: 'Estatísticas', icon: 'chart' },
  { id: 'profile', href: '/perfil', label: 'Perfil', icon: 'user', also: ['/gyms', '/data', '/professor'] },
];

export default function ProtectedLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState('dark');
  const [activeSession, setActiveSession] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const supabase = createClient();

  // Troca de aba sem ida ao servidor: só atualiza a URL (o Next acompanha o history)
  // e a aba certa é desenhada na hora. Rotas fora das abas seguem pelo router normal.
  function go(href) {
    if (href === pathname) { window.scrollTo(0, 0); return; }
    if (TAB_PAGES[href]) {
      window.history.pushState(null, '', href);
      window.scrollTo(0, 0);
    } else {
      router.push(href);
    }
  }

  // Pré-carrega as rotas que não são abas (sessão, academias, professor...)
  useEffect(() => {
    ['/session', '/gyms', '/professor', '/data'].forEach((h) => router.prefetch(h));
  }, [router]);

  useEffect(() => {
    const saved = localStorage.getItem('ferroficha_theme') || 'dark';
    setTheme(saved);
    document.documentElement.setAttribute('data-theme', saved);
  }, []);

  // Reconfere se há treino em andamento a cada troca de rota, para o aviso
  // sumir ao finalizar o treino e aparecer ao reabrir o navegador.
  useEffect(() => {
    setActiveSession(loadActiveSession());
  }, [pathname]);

  useEffect(() => {
    if (!activeSession) return;
    const tick = () => setElapsed((Date.now() - new Date(activeSession.startTime).getTime()) / 1000);
    tick();
    const handle = setInterval(tick, 1000);
    return () => clearInterval(handle);
  }, [activeSession?.startTime]);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('ferroficha_theme', next);
  }

  async function signOut() {
    await supabase.auth.signOut();
    clearCache();
    router.push('/login');
    router.refresh();
  }

  const activeId = TABS.find((t) => [t.href, ...(t.also || [])].some((h) => pathname.startsWith(h)))?.id || (pathname.startsWith('/session') ? 'dashboard' : '');
  const TabPage = TAB_PAGES[pathname];
  const showBanner = activeSession && !pathname.startsWith('/session');

  return (
    <div id="app">
      <header className="topbar">
        <div className="brand" onClick={() => go('/dashboard')} style={{ cursor: 'pointer' }}>
          <div className="brand-plate" />
          <h1>Ferro & Ficha</h1>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={activeId === t.id ? 'active' : ''} onClick={() => go(t.href)}>
              {t.label}
            </button>
          ))}
        </nav>
        <button className="icon-btn" title="Alternar tema" onClick={toggleTheme}>
          <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={18} />
        </button>
        <button className="icon-btn" title="Sair" onClick={signOut}>
          <Icon name="logout" size={18} />
        </button>
      </header>

      {showBanner && (
        <div
          className="ff-banner"
          onClick={() => router.push('/session')}
          style={{
            cursor: 'pointer', background: 'var(--accent)', color: 'var(--accent-ink)',
            padding: '8px 18px', display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 8, fontSize: 13, fontWeight: 700, textAlign: 'center',
          }}
        >
          Treino em andamento · {activeSession.workoutName} · <Digits value={fmtDuration(elapsed)} /> — toque para continuar
        </div>
      )}

      <main>{TabPage ? <TabPage /> : children}</main>

      <nav className="bottom-nav">
        {TABS.map((t) => (
          <button key={t.id} className={activeId === t.id ? 'active' : ''} onClick={() => go(t.href)}>
            <span className="bn-icon"><Icon name={t.icon} size={20} /></span>
            {t.label}
          </button>
        ))}
      </nav>
      <Toaster />
      <ConfirmHost />
    </div>
  );
}
