import { Search, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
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
const PAGE = 50
const clean = (s: string) => s.replace(/[%,()*]/g, ' ').trim()

export function Clientes() {
  const { can } = useAuth()
  const [q, setQ] = usePersisted('clientes.q', '', 'session')
  const [rows, setRows] = useState<Row[] | null>(null)
  const params = useSearchParams()
  const router = useRouter()
  const [creating, setCreating] = useState(false)
  const [version, setVersion] = useState(0)
  const openId = params.get('c')

  // Carga por páginas: la primera al buscar; las siguientes cuando el final de la lista entra en pantalla.
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const sentinel = useRef<HTMLLIElement>(null)

  // Una búsqueda nueva o un cambio en clientes vuelve a la primera página.
  useEffect(() => onChanged('clients', () => { setPage(0); setVersion((v) => v + 1) }), [])
  const search = (v: string) => { setPage(0); setQ(v) }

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
      const from = page * PAGE
      query.order('first_names').order('id').range(from, from + PAGE - 1).then(({ data }) => {
        if (!alive) return
        const got = (data ?? []) as Row[]
        setRows((prev) => (page === 0 ? got : [...(prev ?? []), ...got]))
        setHasMore(got.length === PAGE)
        setLoadingMore(false)
      })
    }, term && page === 0 ? 200 : 0)
    return () => { alive = false; clearTimeout(t) }
  }, [q, version, page])

  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasMore || loadingMore) return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setLoadingMore(true); setPage((p) => p + 1) }
    }, { rootMargin: '400px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, loadingMore, rows])

  // Abrir una ficha agrega una entrada al historial (atrás la cierra); cerrarla la reemplaza.
  const open = (id: string | null) => (id ? router.push(`/clientes?c=${encodeURIComponent(id)}`, { scroll: false }) : router.replace('/clientes', { scroll: false }))

  return (
    <Page title="Clientes" sub="Datos, ficha clínica, evoluciones y archivos"
      actions={can('create.cliente') && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><UserPlus size={20} strokeWidth={1.75} aria-hidden />Nuevo</button>}>
      <div className="search">
        <Search size={20} strokeWidth={1.75} aria-hidden className="search__icon" />
        <input type="search" className="input search__input" aria-label="Buscar cliente" placeholder="Nombre, RUT o teléfono"
          value={q} onChange={(e) => search(e.target.value)} enterKeyHint="search" />
      </div>

      {rows === null ? <ul className="clients" aria-busy="true">{[0, 1, 2, 3].map((i) => <li key={i} className="client client--ghost" />)}</ul>
        : rows.length === 0 ? (
          <div className="empty">
            <p>{q ? `Nadie coincide con “${q}”` : 'Todavía no hay clientes'}</p>
            {can('create.cliente') && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><UserPlus size={20} strokeWidth={1.75} aria-hidden />Crear cliente</button>}
          </div>
        ) : (
          <ul className="clients" data-motion aria-busy={loadingMore}>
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
            {hasMore && <li ref={sentinel} className="client client--ghost" aria-hidden />}
          </ul>
        )}

      {openId && <FichaSheet key={openId} clientId={openId} onClose={() => open(null)} />}
      {creating && <ClienteDialog open onClose={() => setCreating(false)} onSaved={(id) => open(id)} />}
    </Page>
  )
}
