'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Toaster from '@/components/Toaster';

const TABS = [
  { id: 'dashboard', href: '/dashboard', label: 'Início', icon: '🏠' },
  { id: 'workouts', href: '/workouts', label: 'Treinos', icon: '📋' },
  { id: 'gyms', href: '/gyms', label: 'Academias', icon: '🏢' },
  { id: 'history', href: '/history', label: 'Histórico', icon: '🕓' },
  { id: 'stats', href: '/stats', label: 'Estatísticas', icon: '📈' },
  { id: 'data', href: '/data', label: 'Dados', icon: '💾' },
];

export default function ProtectedLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useState('dark');
  const supabase = createClient();

  useEffect(() => {
    const saved = localStorage.getItem('ferroficha_theme') || 'dark';
    setTheme(saved);
    document.documentElement.setAttribute('data-theme', saved);
  }, []);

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

  const activeId = TABS.find((t) => pathname.startsWith(t.href))?.id || (pathname.startsWith('/session') ? 'dashboard' : '');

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
          {theme === 'dark' ? '🌙' : '☀️'}
        </button>
        <button className="icon-btn" title="Sair" onClick={signOut}>
          🚪
        </button>
      </header>

      <main>{children}</main>

      <nav className="bottom-nav">
        {TABS.map((t) => (
          <button key={t.id} className={activeId === t.id ? 'active' : ''} onClick={() => router.push(t.href)}>
            <span className="bn-icon">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
      <Toaster />
    </div>
  );
}
