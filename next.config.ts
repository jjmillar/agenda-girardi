import type { NextConfig } from 'next'

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // TypeScript 7 (nativo) no expone la API que usa el chequeo de `next build`: los tipos se revisan con `tsc` en `npm run build`.
  typescript: { ignoreBuildErrors: true },
}

export default config
