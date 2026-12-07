import { CREATE_DIALOGS } from './createRegistry'
import { CitaDialog } from '../modules/agenda/CitaDialog'
import { ClienteDialog } from '../modules/clientes/ClienteDialog'
import { ServicioDialog } from '../modules/servicios/ServicioDialog'
import { ProductoDialog } from '../modules/inventario/ProductoDialog'
import { ProfesionalDialog, SedeDialog } from '../modules/ajustes/SedesSection'
import { InviteDialog } from '../modules/ajustes/UsuariosSection'
import { DevolucionDialog } from '../modules/devoluciones/DevolucionDialog'
import { MovimientoContableDialog } from '../modules/contabilidad/MovimientoContableDialog'
import { GiftcardDialog } from '../modules/servicios/GiftcardDialog'

// Pop-ups del botón «+»: se registran al cargar el layout de la app (Shell), sin depender de qué página esté abierta.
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

export { CREATE_DIALOGS }
