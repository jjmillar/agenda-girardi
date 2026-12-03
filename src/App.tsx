import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { Loading, Login, MfaEnroll, MfaVerify, NoAccess, Welcome } from './auth/AuthScreens'
import { Page } from './shell/Page'
import { Shell } from './shell/Shell'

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
        <BrowserRouter>
          <Shell>
            <Routes>
              <Route path="/" element={<Page title="Hoy" />} />
              <Route path="/clientes" element={<Page title="Clientes" />} />
              <Route path="/servicios" element={<Page title="Servicios" />} />
              <Route path="/inventario" element={<Page title="Inventario" />} />
              <Route path="/inbox" element={<Page title="Inbox" />} />
              <Route path="/ajustes" element={<Page title="Ajustes" />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Shell>
        </BrowserRouter>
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
