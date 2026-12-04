import { lazy, Suspense } from 'react'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { Loading, Login, MfaEnroll, MfaVerify, NoAccess, Welcome } from './auth/AuthScreens'

// Login y verificación cargan solo lo de autenticación; la app se descarga tras entrar.
const AppMain = lazy(() => import('./AppMain'))

function Gate() {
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
          <AppMain />
        </Suspense>
      )
  }
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}
