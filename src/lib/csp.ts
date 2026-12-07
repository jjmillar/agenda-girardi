// Política de seguridad de contenido (S3). Sin imports: la usan el proxy (servidor) y next.config.
const SUPABASE = 'sfjrukybjpzzocyalgeg.supabase.co'

/** CSP de una visita: solo corren scripts con su nonce (y los que ellos carguen, strict-dynamic). */
export function buildCsp(nonce: string, dev = false): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self'",
    `img-src 'self' data: blob: https://${SUPABASE}`,
    "font-src 'self'",
    `connect-src 'self' https://${SUPABASE} wss://${SUPABASE}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ')
}

/** Cabeceras fijas para todas las respuestas (antes en netlify.toml). */
export const SECURITY_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'Cross-Origin-Opener-Policy': 'same-origin',
}
