import type { NextConfig } from 'next'
import { SECURITY_HEADERS } from './src/lib/csp'

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // TypeScript 7 (nativo) no expone la API que usa el chequeo de `next build`: los tipos se revisan con `tsc` en `npm run build`.
  typescript: { ignoreBuildErrors: true },
  // Cabeceras de seguridad en todo (la CSP con nonce la pone proxy.ts en cada página).
  async headers() {
    return [{ source: '/:path*', headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })) }]
  },
}

export default config
