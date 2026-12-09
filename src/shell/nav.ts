import {
  ArrowLeftRight, Boxes, CalendarDays, CalendarPlus, Gift, HandCoins, MapPin, MessageCircle, Package, ReceiptText,
  Settings, Sparkles, Stethoscope, Undo2, UserPlus, UserRoundCog, Users, type LucideIcon,
} from 'lucide-react'
import { can, type Action, type CreateKey, type Role } from '../auth/permissions'

/** Secciones y acciones de crear, compartidas por el botón flotante (celular) y la barra lateral (escritorio). */
// hideIf: quien puede esa acción ya la tiene en otra sección (D1: Devoluciones dentro de Contabilidad).
export const SECTIONS: { to: string; label: string; icon: LucideIcon; action?: Action; hideIf?: Action }[] = [
  { to: '/', label: 'Agenda', icon: CalendarDays },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/devoluciones', label: 'Devoluciones', icon: HandCoins, action: 'refunds', hideIf: 'accounting' },
  { to: '/contabilidad', label: 'Contabilidad', icon: ReceiptText, action: 'accounting' },
  { to: '/servicios', label: 'Servicios', icon: Sparkles },
  { to: '/inventario', label: 'Inventario', icon: Package },
  { to: '/inbox', label: 'Inbox', icon: MessageCircle },
  { to: '/ajustes', label: 'Ajustes', icon: Settings },
]

export const CREATE_ICON: Record<CreateKey, LucideIcon> = {
  cita: CalendarPlus, cliente: UserPlus, giftcard: Gift, devolucion: Undo2, movimiento: ArrowLeftRight, servicio: Sparkles, producto: Boxes,
  profesional: Stethoscope, sede: MapPin, usuario: UserRoundCog,
}

export const visibleSections = (role: Role) => SECTIONS.filter((s) => (!s.action || can(role, s.action)) && !(s.hideIf && can(role, s.hideIf)))
export const isCurrent = (path: string, to: string) => (to === '/' ? path === '/' : path === to || path.startsWith(to + '/'))
