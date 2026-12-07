import {
  Gift,
  ArrowLeftRight, CalendarDays, CalendarPlus, Boxes, HandCoins, MapPin, Menu, MessageCircle, Package, Plus, ReceiptText,
  Settings, Sparkles, Stethoscope, Undo2, UserPlus, UserRoundCog, Users, X, type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { can, createOptions, type Action, type CreateKey, type Role } from '../auth/permissions'
import './floating-menu.css'

// hideIf: quien puede esa acción ya la tiene en otra sección (D1: Devoluciones dentro de Contabilidad).
const SECTIONS: { to: string; label: string; icon: LucideIcon; action?: Action; hideIf?: Action }[] = [
  { to: '/', label: 'Agenda', icon: CalendarDays },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/devoluciones', label: 'Devoluciones', icon: HandCoins, action: 'refunds', hideIf: 'accounting' },
  { to: '/contabilidad', label: 'Contabilidad', icon: ReceiptText, action: 'accounting' },
  { to: '/servicios', label: 'Servicios', icon: Sparkles },
  { to: '/inventario', label: 'Inventario', icon: Package },
  { to: '/inbox', label: 'Inbox', icon: MessageCircle },
  { to: '/ajustes', label: 'Ajustes', icon: Settings },
]

const CREATE_ICON: Record<CreateKey, LucideIcon> = {
  cita: CalendarPlus, cliente: UserPlus, giftcard: Gift, devolucion: Undo2, movimiento: ArrowLeftRight, servicio: Sparkles, producto: Boxes,
  profesional: Stethoscope, sede: MapPin, usuario: UserRoundCog,
}

interface Props {
  role: Role
  onCreate: (key: CreateKey) => void
  unread?: number
}

/** S2: círculo flotante que abre el menú. S3: con el menú abierto, un círculo igual con "+" para crear. */
export function FloatingMenu({ role, onCreate, unread = 0 }: Props) {
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const close = () => { setOpen(false); setCreating(false) }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const options = createOptions(role)
  const path = usePathname()
  const current = (to: string) => (to === '/' ? path === '/' : path === to || path.startsWith(to + '/'))

  return (
    <>
      {open && <div className="fab-scrim" data-testid="fab-scrim" onClick={close} />}
      <div className="fab" data-open={open || undefined}>
        {open && !creating && (
          <nav className="fab__panel" aria-label="Secciones">
            {/* prefetch: al abrir el menú se precargan las secciones, así el cambio es inmediato. */}
            {SECTIONS.filter((s) => (!s.action || can(role, s.action)) && !(s.hideIf && can(role, s.hideIf))).map(({ to, label, icon: Icon }) => (
              <Link key={to} href={to} prefetch className="fab__item" aria-current={current(to) ? 'page' : undefined} onClick={close}>
                <Icon size={22} strokeWidth={1.75} aria-hidden />
                <span>{label}</span>
                {to === '/inbox' && unread > 0 && <span className="fab__badge num" aria-label={`${unread} sin leer`}>{unread > 99 ? '99+' : unread}</span>}
              </Link>
            ))}
          </nav>
        )}
        {open && creating && (
          <div className="fab__panel" role="menu" aria-label="Crear">
            {options.map(({ key, label }, i) => {
              const Icon = CREATE_ICON[key]
              return (
                <button key={key} type="button" role="menuitem" className={i === 0 ? 'fab__item fab__item--lead' : 'fab__item'}
                  onClick={() => { close(); onCreate(key) }}>
                  <Icon size={22} strokeWidth={1.75} aria-hidden />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        )}
        <div className="fab__stack">
          {open && (
            <button type="button" className="fab__btn fab__btn--plus" aria-label="Crear" aria-expanded={creating}
              onClick={() => setCreating((c) => !c)}>
              <Plus size={26} strokeWidth={2} aria-hidden />
            </button>
          )}
          <button type="button" className="fab__btn" aria-label={open ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={open}
            onClick={() => (open ? close() : setOpen(true))}>
            {open ? <X size={26} strokeWidth={2} aria-hidden /> : <Menu size={26} strokeWidth={2} aria-hidden />}
            {!open && unread > 0 && <span className="fab__dot" aria-hidden />}
          </button>
        </div>
      </div>
    </>
  )
}
