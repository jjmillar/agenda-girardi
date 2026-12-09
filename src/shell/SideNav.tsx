import { Plus } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { createOptions, type CreateKey, type Role } from '../auth/permissions'
import { CREATE_ICON, isCurrent, visibleSections } from './nav'
import './sidenav.css'

interface Props {
  role: Role
  onCreate: (key: CreateKey) => void
  unread?: number
}

/** U8: en escritorio el menú es una barra lateral fija; en celular sigue el botón flotante (el CSS elige cuál se ve). */
export function SideNav({ role, onCreate, unread = 0 }: Props) {
  const [creating, setCreating] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const path = usePathname()

  useEffect(() => {
    if (!creating) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setCreating(false) }
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setCreating(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [creating])

  return (
    <aside className="sidenav" aria-label="Menú">
      <Link href="/" className="sidenav__brand">
        <img src="/logo.svg" alt="" width={24} height={29} />
        <span>Agenda Girardi</span>
      </Link>

      <div className="sidenav__create" ref={box}>
        <button type="button" className="btn btn-primary btn-block sidenav__create-btn" aria-expanded={creating}
          onClick={() => setCreating((c) => !c)}>
          <Plus size={20} strokeWidth={2} aria-hidden /> Crear
        </button>
        {creating && (
          <div className="sidenav__menu" role="menu" aria-label="Crear">
            {createOptions(role).map(({ key, label }) => {
              const Icon = CREATE_ICON[key]
              return (
                <button key={key} type="button" role="menuitem" className="sidenav__item"
                  onClick={() => { setCreating(false); onCreate(key) }}>
                  <Icon size={20} strokeWidth={1.75} aria-hidden />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      <nav className="sidenav__nav" aria-label="Secciones">
        {visibleSections(role).map(({ to, label, icon: Icon }) => (
          <Link key={to} href={to} prefetch className="sidenav__item" aria-current={isCurrent(path, to) ? 'page' : undefined}>
            <Icon size={20} strokeWidth={1.75} aria-hidden />
            <span>{label}</span>
            {to === '/inbox' && unread > 0 && <span className="sidenav__badge num" aria-label={`${unread} sin leer`}>{unread > 99 ? '99+' : unread}</span>}
          </Link>
        ))}
      </nav>
    </aside>
  )
}
