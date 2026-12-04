import type { ReactNode } from 'react'
import './page.css'

/** Encabezado y cuerpo comunes de cada sección (sin eyebrow: el título habla solo). */
export function Page({ title, sub, actions, children }: { title: string; sub?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <main className="page enter">
      <div className="page__brand">
        <img src="/logo.svg" alt="" width={20} height={24} />
        <span>Agenda Girardi</span>
      </div>
      <header className="page__head">
        <div className="page__titles">
          <h1 className="page__title">{title}</h1>
          {sub && <p className="page__sub muted">{sub}</p>}
        </div>
        {actions && <div className="page__actions">{actions}</div>}
      </header>
      {children}
    </main>
  )
}
