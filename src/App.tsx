import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { Loading, Login, MfaEnroll, MfaVerify, NoAccess, Welcome } from './auth/AuthScreens'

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
          <Routes>
            <Route path="/" element={<main><h1>Hoy</h1></main>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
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
