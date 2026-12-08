import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import '@fontsource-variable/inter'
import '@fontsource-variable/cormorant-garamond'
import '../src/index.css'
import { THEME_BOOT } from '../src/lib/themeBoot'

export const metadata: Metadata = {
  title: 'Agenda Girardi',
  manifest: '/manifest.webmanifest',
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Agenda', statusBarStyle: 'default' },
  other: { 'mobile-web-app-capable': 'yes' },
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' }

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined // CSP por visita (proxy.ts)
  return (
    // El tema se fija en <html> antes de hidratar (data-theme): no es un error de hidratación.
    <html lang="es" suppressHydrationWarning>
      <head>
        {/* Texto fijo del propio código (sin datos de usuarios): aplica el tema guardado antes del primer pintado. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
