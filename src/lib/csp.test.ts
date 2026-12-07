// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { buildCsp, SECURITY_HEADERS } from './csp'
import { proxy } from '../../proxy'

const directives = (csp: string) => Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]))

describe('migracion-nextjs S3: CSP con nonce por visita', () => {
  it('scripts solo con el nonce de la visita (strict-dynamic), sin unsafe-inline ni unsafe-eval en producción', () => {
    const d = directives(buildCsp('abc123'))
    expect(d['script-src']).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"])
    expect(buildCsp('abc123')).not.toMatch(/unsafe-inline|unsafe-eval/)
  })

  it('el resto de la política queda igual que antes: propio origen y Supabase por HTTPS/WSS', () => {
    const d = directives(buildCsp('n'))
    const sb = 'https://sfjrukybjpzzocyalgeg.supabase.co'
    expect(d['default-src']).toEqual(["'self'"])
    expect(d['style-src']).toEqual(["'self'"])
    expect(d['connect-src']).toEqual(["'self'", sb, 'wss://sfjrukybjpzzocyalgeg.supabase.co'])
    expect(d['img-src']).toEqual(["'self'", 'data:', 'blob:', sb])
    expect(d['frame-ancestors']).toEqual(["'none'"])
    expect(d['object-src']).toEqual(["'none'"])
    expect(d['base-uri']).toEqual(["'self'"])
    expect(d['form-action']).toEqual(["'self'"])
    expect(d).toHaveProperty('upgrade-insecure-requests')
  })

  it('en desarrollo permite eval (lo necesita el modo dev de Next), nunca en producción', () => {
    expect(directives(buildCsp('n', true))['script-src']).toContain("'unsafe-eval'")
  })

  it('se mantienen las cabeceras de seguridad de siempre', () => {
    expect(SECURITY_HEADERS).toMatchObject({
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
      'Cross-Origin-Opener-Policy': 'same-origin',
    })
  })

  it('el proxy genera un nonce distinto por visita y lo pasa a la página y al navegador', () => {
    const a = proxy(new NextRequest('https://agenda.test/clientes'))
    const b = proxy(new NextRequest('https://agenda.test/clientes'))
    const nonce = (r: Response) => r.headers.get('Content-Security-Policy')!.match(/'nonce-([^']+)'/)![1]
    expect(nonce(a)).toMatch(/^[A-Za-z0-9+/=]{16,}$/)
    expect(nonce(a)).not.toBe(nonce(b))
    expect(a.headers.get('x-middleware-request-x-nonce')).toBe(nonce(a))
  })
})
