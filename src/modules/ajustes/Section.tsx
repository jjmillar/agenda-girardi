import { ChevronDown, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** Sección de acordeón: todas en la misma página (sin pestañas); el estado abierto se recuerda. */
export function Section({ id, title, sub, icon: Icon, open, onToggle, children }: {
  id: string; title: string; sub?: ReactNode; icon: LucideIcon; open: boolean; onToggle: (id: string) => void; children: ReactNode
}) {
  return (
    <details id={id} className="acc" aria-label={title} open={open}>
      <summary className="acc__sum" onClick={(e) => { e.preventDefault(); onToggle(id) }}>
        <span className="acc__icon"><Icon size={22} strokeWidth={1.75} aria-hidden /></span>
        <span className="acc__titles"><span className="acc__title">{title}</span>{sub && <span className="acc__sub">{sub}</span>}</span>
        <ChevronDown size={22} strokeWidth={1.75} aria-hidden className="acc__chev" />
      </summary>
      <div className="acc__body">{children}</div>
    </details>
  )
}
