'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import Toaster from '@/components/Toaster';
import ConfirmHost from '@/components/ConfirmHost';
import { loadActiveSession, fmtDuration } from '@/lib/utils';

// "also": outras rotas que deixam a aba marcada (Academias e Dados agora moram em Perfil)
const TABS = [
  { id: 'dashboard', href: '/dashboard', label: 'Início', icon: 'home' },
  { id: 'workouts', href: '/workouts', label: 'Treinos', icon: 'clipboard' },
  { id: 'history', href: '/history', label: 'Histórico', icon: 'clock' },
  { id: 'stats', href: '/stats', label: 'Estatísticas', icon: 'chart' },
  { id: 'social', href: '/social', label: 'Social', icon: 'users' },
  { id: 'profile', href: '/perfil', label: 'Perfil', icon: 'user', also: ['/gyms', '/data', '/professor'] },
];

export default function ProtectedLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState('dark');
  const [activeSession, setActiveSession] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const supabase = createClient();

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
    router.push('/login');
    router.refresh();
  }

  const activeId = TABS.find((t) => [t.href, ...(t.also || [])].some((h) => pathname.startsWith(h)))?.id || (pathname.startsWith('/session') ? 'dashboard' : '');
  const showBanner = activeSession && !pathname.startsWith('/session');

  return (
    <div id="app">
      <header className="topbar">
        <div className="brand" onClick={() => router.push('/dashboard')} style={{ cursor: 'pointer' }}>
          <div className="brand-plate" />
          <div>
            <h1>Ferro & Ficha</h1>
            <span>diário de treino hospedado</span>
          </div>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={activeId === t.id ? 'active' : ''} onClick={() => router.push(t.href)}>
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
          Treino em andamento · {activeSession.workoutName} · {fmtDuration(elapsed)} — toque para continuar
        </div>
      )}

      <main>{children}</main>

      <nav className="bottom-nav">
        {TABS.map((t) => (
          <button key={t.id} className={activeId === t.id ? 'active' : ''} onClick={() => router.push(t.href)}>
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
