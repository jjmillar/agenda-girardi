import { Menu, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createOptions, type CreateKey, type Role } from '../auth/permissions'
import { CREATE_ICON, isCurrent, visibleSections } from './nav'
import './floating-menu.css'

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
  const current = (to: string) => isCurrent(path, to)

  return (
    <>
      {open && <div className="fab-scrim" data-testid="fab-scrim" onClick={close} />}
      <div className="fab" data-open={open || undefined}>
        {open && !creating && (
          <nav className="fab__panel" aria-label="Secciones">
            {/* prefetch: al abrir el menú se precargan las secciones, así el cambio es inmediato. */}
            {visibleSections(role).map(({ to, label, icon: Icon }) => (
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
