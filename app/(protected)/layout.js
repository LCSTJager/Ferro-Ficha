'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { createClient } from '@/lib/supabase/client';
import { countRequests } from '@/lib/requests';
import { countInbox, loadResponses, newResponses, markResponsesSeen } from '@/lib/sends';
import { toast } from '@/lib/toast';
import Toaster from '@/components/Toaster';
import ConfirmHost from '@/components/ConfirmHost';
import { loadActiveSession, fmtDuration } from '@/lib/utils';
import Digits from '@/components/Digits';
import { hydrateCache } from '@/lib/cache';
import { syncPush } from '@/lib/push';
import PushPrompt from '@/components/PushPrompt';
import TermsGate from '@/components/TermsGate';
import GlassRefract from '@/components/GlassRefract';
// As 5 abas vêm junto com o app: trocar de aba não busca nada na rede
import DashboardPage from './dashboard/page';
import WorkoutsPage from './workouts/page';
import MedidasPage from './medidas/page';
import StatsPage from './stats/page';
import PerfilPage from './perfil/page';

const TAB_PAGES = {
  '/dashboard': DashboardPage,
  '/workouts': WorkoutsPage,
  '/medidas': MedidasPage,
  '/stats': StatsPage,
  '/perfil': PerfilPage,
};

// "also": outras rotas que deixam a aba marcada (Academias e Dados agora moram em Perfil)
const TABS = [
  { id: 'dashboard', href: '/dashboard', label: 'Início', icon: 'home' },
  { id: 'workouts', href: '/workouts', label: 'Fichas', icon: 'clipboard' },
  { id: 'medidas', href: '/medidas', label: 'Medidas', icon: 'ruler' },
  { id: 'stats', href: '/stats', label: 'Estatísticas', icon: 'chart' },
  { id: 'profile', href: '/perfil', label: 'Perfil', icon: 'user', also: ['/history', '/gyms', '/data', '/professor', '/configuracoes'] },
];

export default function ProtectedLayout({ children }) {
  const pathname = usePathname();
  const [inboxCount, setInboxCount] = useState(0);
  const [reqCount, setReqCount] = useState(0);
  const checkingResp = useRef(false);
  const router = useRouter();
  const [theme, setTheme] = useState('dark');
  const [ready, setReady] = useState(false); // cache do aparelho carregado (as abas só desenham depois, sem divergir do servidor)
  const [activeSession, setActiveSession] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getSession() // local, sem ida ao servidor
      .then(({ data }) => hydrateCache(data?.session?.user?.id))
      .catch(() => {})
      .finally(() => setReady(true));
    // avisos: renova a assinatura do aparelho (se já estiver ligada)
    syncPush(supabase);
    // Android: guarda o evento de "instalar app" para o guia usar
    const onPrompt = (e) => { e.preventDefault(); window.__ffInstall = e; };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  // Troca de aba sem ida ao servidor: só atualiza a URL (o Next acompanha o history)
  // e a aba certa é desenhada na hora. Rotas fora das abas seguem pelo router normal.
  useEffect(() => { document.querySelector('#app main')?.scrollTo(0, 0); }, [pathname]); // rota nova começa no topo
  const toTop = () => { window.scrollTo(0, 0); document.querySelector('#app main')?.scrollTo(0, 0); };
  function go(href) {
    if (href === pathname) { toTop(); return; }
    if (TAB_PAGES[href]) {
      window.history.pushState(null, '', href);
      toTop();
    } else {
      router.push(href);
    }
  }

  // Pré-carrega as rotas que não são abas (sessão, academias, professor...)
  // fichas recebidas: confere ao entrar, ao trocar de tela e ao voltar para o app
  useEffect(() => {
    let alive = true;
    const check = () => {
      countInbox(supabase).then((n) => { if (alive) setInboxCount(n); }).catch(() => {});
      countRequests(supabase).then((n) => { if (alive) setReqCount(n); }).catch(() => {});
      if (checkingResp.current) return;
      checkingResp.current = true;
      loadResponses(supabase).then((list) => {
        const fresh = newResponses(list);
        if (!fresh.length) return;
        markResponsesSeen(fresh); // marca antes do aviso: duas checagens seguidas não repetem
        if (fresh.length === 1) {
          const r = fresh[0];
          toast(`${r.who.display_name} ${r.status === 'accepted' ? 'aceitou' : 'recusou'} "${r.name}"`);
        } else toast(`${fresh.length} respostas às suas fichas`);
      }).catch(() => {}).finally(() => { checkingResp.current = false; });
    };
    check();
    window.addEventListener('focus', check);
    return () => { alive = false; window.removeEventListener('focus', check); };
  }, [pathname]);

  useEffect(() => {
    ['/session', '/gyms', '/professor', '/data', '/configuracoes'].forEach((h) => router.prefetch(h));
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
      </header>

      {showBanner && (
        <div
          className="ff-banner"
          onClick={() => router.push('/session')}
          style={{
            cursor: 'pointer', background: 'var(--accent)', color: 'var(--accent-ink)',
            padding: '10px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            gap: 12, fontSize: 14, fontWeight: 700,
          }}
        >
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeSession.workoutName}</span>
          <Digits value={fmtDuration(elapsed)} />
          <span style={{ textDecoration: 'underline' }}>Continuar</span>
        </div>
      )}

      <main>{ready ? (TabPage ? <TabPage /> : children) : null}</main>

      <nav className="bottom-nav">
        {TABS.map((t) => (
          <button key={t.id} className={activeId === t.id ? 'active' : ''} onClick={() => go(t.href)}>
            <span className="bn-icon"><Icon name={t.icon} size={20} />{t.id === 'workouts' && inboxCount > 0 && <span className="bn-badge">{inboxCount > 9 ? '9+' : inboxCount}</span>}{t.id === 'profile' && reqCount > 0 && <span className="bn-badge">{reqCount > 9 ? '9+' : reqCount}</span>}</span>
            {t.label}
          </button>
        ))}
      </nav>
      {ready && <TermsGate />}
      <GlassRefract />
      {ready && <PushPrompt />}
      <Toaster />
      <ConfirmHost />
    </div>
  );
}
