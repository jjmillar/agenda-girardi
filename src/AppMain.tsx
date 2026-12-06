import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Shell } from './shell/Shell'
import { CREATE_DIALOGS } from './shell/createRegistry'
import { Agenda } from './modules/agenda/Agenda'
import { CitaDialog } from './modules/agenda/CitaDialog'
import { ClienteDialog } from './modules/clientes/ClienteDialog'
import { ServicioDialog } from './modules/servicios/ServicioDialog'
import { ProductoDialog } from './modules/inventario/ProductoDialog'
import { ProfesionalDialog, SedeDialog } from './modules/ajustes/SedesSection'
import { InviteDialog } from './modules/ajustes/UsuariosSection'
import { DevolucionDialog } from './modules/devoluciones/DevolucionDialog'
import { MovimientoContableDialog } from './modules/contabilidad/MovimientoContableDialog'
import { GiftcardDialog } from './modules/servicios/GiftcardDialog'

// La agenda es la pantalla de inicio: va en este bloque. El resto se descarga al abrirse.
const Clientes = lazy(() => import('./modules/clientes/Clientes').then((m) => ({ default: m.Clientes })))
const Servicios = lazy(() => import('./modules/servicios/Servicios').then((m) => ({ default: m.Servicios })))
const Inventario = lazy(() => import('./modules/inventario/Inventario').then((m) => ({ default: m.Inventario })))
const Inbox = lazy(() => import('./modules/inbox/Inbox').then((m) => ({ default: m.Inbox })))
const Devoluciones = lazy(() => import('./modules/devoluciones/Devoluciones').then((m) => ({ default: m.Devoluciones })))
const Contabilidad = lazy(() => import('./modules/contabilidad/Contabilidad').then((m) => ({ default: m.Contabilidad })))
const Ajustes = lazy(() => import('./modules/ajustes/Ajustes').then((m) => ({ default: m.Ajustes })))

CREATE_DIALOGS.cita = CitaDialog
CREATE_DIALOGS.cliente = ClienteDialog
CREATE_DIALOGS.servicio = ServicioDialog
CREATE_DIALOGS.producto = ProductoDialog
CREATE_DIALOGS.profesional = ProfesionalDialog
CREATE_DIALOGS.sede = SedeDialog
CREATE_DIALOGS.usuario = InviteDialog
CREATE_DIALOGS.devolucion = DevolucionDialog
CREATE_DIALOGS.movimiento = MovimientoContableDialog
CREATE_DIALOGS.giftcard = GiftcardDialog

export default function AppMain() {
  return (
    <BrowserRouter>
      <Shell>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Agenda />} />
            <Route path="/clientes" element={<Clientes />} />
            <Route path="/servicios" element={<Servicios />} />
            <Route path="/inventario" element={<Inventario />} />
            <Route path="/devoluciones" element={<Devoluciones />} />
            <Route path="/contabilidad" element={<Contabilidad />} />
            <Route path="/inbox" element={<Inbox />} />
            <Route path="/ajustes" element={<Ajustes />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Shell>
    </BrowserRouter>
  )
}
