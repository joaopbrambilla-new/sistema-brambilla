import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import type { AppMetadata } from '@/types/database'

// Routes accessible without authentication
const PUBLIC_PREFIXES = ['/login', '/invite', '/auth/callback', '/api/webhooks']

// Routes that require user_type = 'internal'
const INTERNAL_PREFIXES = [
  '/dashboard', '/clientes', '/crm', '/tarefas',
  '/criativos', '/relatorios', '/admin', '/configuracoes',
]

// Sub-rota de /configuracoes acessível também a gestor (todas as outras: admin_master apenas).
const CONFIGURACOES_GESTOR_ALLOWED = '/configuracoes/relatorios'

// Routes that require user_type = 'external'
const EXTERNAL_PREFIXES = ['/pipeline', '/leads']

function matchesPrefix(pathname: string, prefixes: string[]) {
  return prefixes.some(p => pathname === p || pathname.startsWith(p + '/'))
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const { supabaseResponse, user } = await updateSession(request)

  // 1. Public routes — no auth needed
  if (matchesPrefix(pathname, PUBLIC_PREFIXES)) {
    if (user) {
      // Redirect already-authenticated users away from /login
      if (pathname.startsWith('/login')) {
        const metadata = user.app_metadata as AppMetadata
        const url = request.nextUrl.clone()
        url.pathname = metadata.user_type === 'external' ? '/pipeline' : '/dashboard'
        return NextResponse.redirect(url)
      }
    }
    return supabaseResponse
  }

  // 2. Unauthenticated — redirect to login
  if (!user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  const metadata = user.app_metadata as AppMetadata

  // 3. External user trying to access internal routes
  if (matchesPrefix(pathname, INTERNAL_PREFIXES) && metadata.user_type !== 'internal') {
    const url = request.nextUrl.clone()
    url.pathname = '/pipeline'
    return NextResponse.redirect(url)
  }

  // 4. Internal user trying to access external routes
  if (matchesPrefix(pathname, EXTERNAL_PREFIXES) && metadata.user_type !== 'external') {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  // 5. /configuracoes — restrito por role. Gestor só acessa /configuracoes/relatorios;
  //    demais roles internas (social_media, sdr, designer, editor, colaborador) → /dashboard.
  if (pathname === '/configuracoes' || pathname.startsWith('/configuracoes/')) {
    const role = metadata.role
    if (role === 'admin_master') {
      // acesso total
    } else if (role === 'gestor') {
      const allowed = pathname === CONFIGURACOES_GESTOR_ALLOWED
        || pathname.startsWith(CONFIGURACOES_GESTOR_ALLOWED + '/')
      if (!allowed) {
        const url = request.nextUrl.clone()
        url.pathname = CONFIGURACOES_GESTOR_ALLOWED
        return NextResponse.redirect(url)
      }
    } else {
      const url = request.nextUrl.clone()
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
