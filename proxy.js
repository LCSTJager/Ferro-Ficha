import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';

export async function proxy(request) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getSession() lê e (se preciso) renova o cookie localmente, sem ir ao servidor do
  // Supabase a cada navegação (getUser() custava uma ida e volta aos EUA por clique).
  // Aqui só decidimos o redirecionamento: os dados continuam protegidos pelo RLS,
  // que valida o token em cada consulta.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user ?? null;

  const path = request.nextUrl.pathname;
  const isLoginRoute = path.startsWith('/login');
  const isPublicRoute = path === '/termos' || path === '/privacidade' || path === '/redefinir'; // páginas legais abrem sem login

  if (!user && !isLoginRoute && !isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    // lembra para onde a pessoa queria ir (ex.: um link de ficha compartilhada)
    url.search = '';
    if (path !== '/' && path !== '/dashboard') {
      url.searchParams.set('next', path + request.nextUrl.search);
    }
    return NextResponse.redirect(url);
  }
  if (user && isLoginRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|.*\\.(?:svg|png|ico)$).*)'],
};
