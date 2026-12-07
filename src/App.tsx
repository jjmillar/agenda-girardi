'use client'
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { Loading, Login, MfaEnroll, MfaVerify, NoAccess, Welcome } from './auth/AuthScreens'
import { applyTheme } from './lib/theme'
import { initInstall } from './pwa/install'

// Login y verificación cargan solo lo de autenticación; el menú y los pop-ups de crear se descargan tras entrar.
const Shell = lazy(() => import('./shell/Shell').then((m) => ({ default: m.Shell })))

initInstall() // escuchar beforeinstallprompt desde el arranque: Chrome lo dispara una sola vez

function Gate({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  switch (status) {
    case 'loading': return <Loading />
    case 'signed-out': return <Login />
    case 'welcome': return <Welcome />
    case 'mfa-enroll': return <MfaEnroll />
    case 'mfa-verify': return <MfaVerify />
    case 'no-access': return <NoAccess />
    case 'ready':
      return (
        <Suspense fallback={<Loading />}>
          <Shell>{children}</Shell>
        </Suspense>
      )
  }
}

/** Puerta de sesión de la app (layout de Next.js): solo con sesión y rol muestra la página pedida. */
export default function App({ children }: { children?: ReactNode }) {
  useEffect(() => {
    applyTheme()
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') void navigator.serviceWorker.register('/sw.js')
  }, [])
  return (
    <AuthProvider>
      <Gate>{children}</Gate>
    </AuthProvider>
  )
}
