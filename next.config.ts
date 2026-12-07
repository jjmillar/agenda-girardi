import type { NextConfig } from 'next'
import { fileURLToPath } from 'node:url'
import { SECURITY_HEADERS } from './src/lib/csp'

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Raíz del proyecto explícita: hay otro package-lock.json en la carpeta de usuario y Next lo tomaría como raíz.
  turbopack: { root: fileURLToPath(new URL('.', import.meta.url)) },
  // TypeScript 7 (nativo) no expone la API que usa el chequeo de `next build`: los tipos se revisan con `tsc` en `npm run build`.
  typescript: { ignoreBuildErrors: true },
  // SPA rápida: las páginas son dinámicas (nonce por visita); el navegador guarda 5 min las ya visitadas o precargadas.
  experimental: { staleTimes: { dynamic: 300 } },
  // Cabeceras de seguridad en todo (la CSP con nonce la pone proxy.ts en cada página).
  async headers() {
    return [{ source: '/:path*', headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })) }]
  },
}

export default config
