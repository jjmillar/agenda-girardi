import { NextResponse, type NextRequest } from 'next/server'
import { buildCsp } from './src/lib/csp'

/** Cada visita recibe un nonce nuevo: Next lo pone en sus scripts y el layout en el del tema (S3). */
export function proxy(request: NextRequest) {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  const nonce = btoa(String.fromCharCode(...bytes))
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development')

  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)
  headers.set('Content-Security-Policy', csp)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', csp)
  return response
}

export const config = {
  // Páginas y datos de navegación; no los archivos estáticos (no ejecutan HTML).
  matcher: [{
    source: '/((?!_next/static|_next/image|favicon.svg|logo.svg|icons/|sw.js|manifest.webmanifest).*)',
    missing: [{ type: 'header', key: 'next-router-prefetch' }, { type: 'header', key: 'purpose', value: 'prefetch' }],
  }],
}
