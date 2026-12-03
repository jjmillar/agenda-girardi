import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { Loading, Login, MfaEnroll, MfaVerify, NoAccess, Welcome } from './auth/AuthScreens'
import { Shell } from './shell/Shell'
import { CREATE_DIALOGS } from './shell/createRegistry'
import { Agenda } from './modules/agenda/Agenda'
import { CitaDialog } from './modules/agenda/CitaDialog'
import { Clientes } from './modules/clientes/Clientes'
import { ClienteDialog } from './modules/clientes/ClienteDialog'
import { Ajustes } from './modules/ajustes/Ajustes'
import { ProfesionalDialog, SedeDialog } from './modules/ajustes/SedesSection'
import { InviteDialog } from './modules/ajustes/UsuariosSection'
import { Inbox } from './modules/inbox/Inbox'
import { Inventario } from './modules/inventario/Inventario'
import { ProductoDialog } from './modules/inventario/ProductoDialog'
import { Servicios } from './modules/servicios/Servicios'
import { ServicioDialog } from './modules/servicios/ServicioDialog'

CREATE_DIALOGS.cita = CitaDialog
CREATE_DIALOGS.cliente = ClienteDialog
CREATE_DIALOGS.servicio = ServicioDialog
CREATE_DIALOGS.producto = ProductoDialog
CREATE_DIALOGS.profesional = ProfesionalDialog
CREATE_DIALOGS.sede = SedeDialog
CREATE_DIALOGS.usuario = InviteDialog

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
              <Route path="/" element={<Agenda />} />
              <Route path="/clientes" element={<Clientes />} />
              <Route path="/servicios" element={<Servicios />} />
              <Route path="/inventario" element={<Inventario />} />
              <Route path="/inbox" element={<Inbox />} />
              <Route path="/ajustes" element={<Ajustes />} />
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
