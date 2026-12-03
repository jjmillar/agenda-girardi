import { Search, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { usePersisted } from '../../lib/persist'
import { onChanged } from '../../lib/events'
import { Page } from '../../shell/Page'
import { ClienteDialog } from './ClienteDialog'
import { FichaSheet } from './FichaSheet'
import { fullName, type Client } from './types'
import './clientes.css'

type Row = Pick<Client, 'id' | 'first_names' | 'last_name_p' | 'last_name_m' | 'rut' | 'phone'>
const clean = (s: string) => s.replace(/[%,()*]/g, ' ').trim()

export function Clientes() {
  const { can } = useAuth()
  const [q, setQ] = usePersisted('clientes.q', '', 'session')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const [version, setVersion] = useState(0)
  const openId = params.get('c')

  useEffect(() => onChanged('clients', () => setVersion((v) => v + 1)), [])

  useEffect(() => {
    let alive = true
    const term = clean(q)
    const t = setTimeout(() => {
      let query = supabase.from('clients').select('id, first_names, last_name_p, last_name_m, rut, phone').eq('active', true)
      if (term.length >= 2) {
        const digits = term.replace(/\D/g, '')
        const parts = [`first_names.ilike.%${term}%`, `last_name_p.ilike.%${term}%`, `last_name_m.ilike.%${term}%`]
        if (digits.length >= 3) parts.push(`rut.ilike.%${digits.slice(0, 8)}%`, `phone.ilike.%${digits}%`)
        query = query.or(parts.join(','))
      }
      query.order('first_names').limit(50).then(({ data }) => { if (alive) setRows((data ?? []) as Row[]) })
    }, term ? 200 : 0)
    return () => { alive = false; clearTimeout(t) }
  }, [q, version])

  const open = (id: string | null) => setParams(id ? { c: id } : {}, { replace: !id })

  return (
    <Page title="Clientes" sub="Datos, ficha clínica, evoluciones y archivos"
      actions={can('create.cliente') && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><UserPlus size={20} strokeWidth={1.75} aria-hidden />Nuevo</button>}>
      <div className="search">
        <Search size={20} strokeWidth={1.75} aria-hidden className="search__icon" />
        <input type="search" className="input search__input" aria-label="Buscar cliente" placeholder="Nombre, RUT o teléfono"
          value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
      </div>

      {rows === null ? <ul className="clients" aria-busy="true">{[0, 1, 2, 3].map((i) => <li key={i} className="client client--ghost" />)}</ul>
        : rows.length === 0 ? (
          <div className="empty">
            <p>{q ? `Nadie coincide con “${q}”` : 'Todavía no hay clientes'}</p>
            {can('create.cliente') && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><UserPlus size={20} strokeWidth={1.75} aria-hidden />Crear cliente</button>}
          </div>
        ) : (
          <ul className="clients" data-motion>
            {rows.map((c) => (
              <li key={c.id}>
                <button type="button" className="client" onClick={() => open(c.id)}>
                  <span className="client__avatar" aria-hidden>{c.first_names.charAt(0)}{c.last_name_p?.charAt(0) ?? ''}</span>
                  <span className="client__main">
                    <span className="client__name">{fullName(c)}</span>
                    <span className="client__meta num">{[c.phone, c.rut].filter(Boolean).join(' · ') || 'Sin contacto'}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

      {openId && <FichaSheet key={openId} clientId={openId} onClose={() => open(null)} />}
      {creating && <ClienteDialog open onClose={() => setCreating(false)} onSaved={(id) => open(id)} />}
    </Page>
  )
}
