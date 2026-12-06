import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { onChanged } from '../../lib/events'
import { clp } from '../../lib/dates'
import { Page } from '../../shell/Page'
import { ServicioDialog } from './ServicioDialog'
import { GiftcardsSection } from './Giftcards'
import type { Service } from './types'
import './servicios.css'

export function Servicios() {
  const { can } = useAuth()
  const manage = can('manage.catalog')
  const [list, setList] = useState<Service[] | null>(null)
  const [open, setOpen] = useState<Service | null>(null)
  const [creating, setCreating] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => onChanged('catalog', () => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let alive = true
    supabase.from('services').select('id, name, category, duration_min, price, description, color, active, service_items(item_id, quantity)').order('name')
      .then(({ data }) => { if (alive) setList((data ?? []) as Service[]) })
    return () => { alive = false }
  }, [version])

  const visible = (list ?? []).filter((s) => manage || s.active).sort((a, b) => Number(b.active) - Number(a.active))

  return (
    <Page title="Servicios" sub={manage ? 'Precio, duración e insumos de cada tratamiento' : 'Precio, duración e insumos (solo lectura)'}
      actions={manage && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={20} strokeWidth={1.75} aria-hidden />Nuevo</button>}>
      {list === null ? <ul className="svcs" aria-busy="true">{[0, 1, 2].map((i) => <li key={i} className="svc svc--ghost" />)}</ul>
        : visible.length === 0 ? (
          <div className="empty"><p>Todavía no hay servicios</p>
            {manage && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={20} strokeWidth={1.75} aria-hidden />Crear servicio</button>}</div>
        ) : (
          <ul className="svcs" data-motion>
            {visible.map((s) => (
              <li key={s.id}>
                <button type="button" className="svc" data-inactive={!s.active || undefined} onClick={() => setOpen(s)} style={{ ['--c' as string]: s.color ?? 'var(--primary)' }}>
                  <span className="svc__dot" aria-hidden />
                  <span className="svc__main">
                    <span className="svc__name">{s.name}</span>
                    <span className="svc__meta">{[s.category, `${s.service_items.length} ${s.service_items.length === 1 ? 'insumo' : 'insumos'}`].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="svc__side">
                    {s.active ? <span className="num strong">{clp(s.price)}</span> : <span className="chip">Inactivo</span>}
                    <small className="num muted">{s.duration_min} min</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      <GiftcardsSection />
      {open && <ServicioDialog open service={open} onClose={() => setOpen(null)} />}
      {creating && <ServicioDialog open onClose={() => setCreating(false)} />}
    </Page>
  )
}
