'use client'
import type { ReactNode } from 'react'
import App from '../../src/App'

/** Layout compartido de todos los menús (S2): puerta de sesión + menú flotante; cada menú es una página. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <App>{children}</App>
}
