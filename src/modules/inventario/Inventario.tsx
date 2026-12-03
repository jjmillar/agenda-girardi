import { ArrowLeftRight, PackagePlus, Pencil } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { usePersisted } from '../../lib/persist'
import { onChanged } from '../../lib/events'
import { clp, longDate, toISODate } from '../../lib/dates'
import { qty } from '../../lib/numbers'
import { Page } from '../../shell/Page'
import { Modal } from '../../ui/Modal'
import { MovimientoDialog } from './MovimientoDialog'
import { ProductoDialog } from './ProductoDialog'
import { REASON, type Item, type Sede, type StockRow } from './types'
import './inventario.css'

/** S5: stock por sede; "Stock bajo" destacado. Nicole solo lee. */
export function Inventario() {
  const { can } = useAuth()
  const manage = can('manage.catalog')
  const [sede, setSede] = usePersisted('inventario.sede', '')
  const [sedes, setSedes] = useState<Sede[]>([])
  const [items, setItems] = useState<Item[] | null>(null)
  const [stock, setStock] = useState<StockRow[]>([])
  const [open, setOpen] = useState<Item | null>(null)
  const [creating, setCreating] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => onChanged('inventory', () => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('sedes').select('id, name').eq('active', true).order('name'),
      supabase.from('inventory_items').select('id, name, sku, unit, cost, min_stock, active').order('name'),
      supabase.from('inventory_stock').select('item_id, sede_id, quantity, low'),
    ]).then(([s, i, st]) => {
      if (!alive) return
      setSedes((s.data ?? []) as Sede[])
      setItems((i.data ?? []) as Item[])
      setStock((st.data ?? []) as StockRow[])
    })
    return () => { alive = false }
  }, [version])

  const rows = useMemo(() => (items ?? []).filter((i) => i.active).map((i) => {
    const mine = stock.filter((s) => s.item_id === i.id && (!sede || s.sede_id === sede))
    const lowIn = mine.filter((s) => s.low).map((s) => sedes.find((x) => x.id === s.sede_id)?.name).filter(Boolean) as string[]
    return { item: i, quantity: mine.reduce((a, s) => a + Number(s.quantity), 0), low: lowIn.length > 0, lowIn }
  }).sort((a, b) => Number(b.low) - Number(a.low) || a.item.name.localeCompare(b.item.name, 'es')), [items, stock, sede, sedes])
  const lows = rows.filter((r) => r.low).length

  return (
    <Page title="Inventario"
      sub={items === null ? 'Cargando…' : lows ? `${lows} ${lows === 1 ? 'producto' : 'productos'} con stock bajo` : 'Todo sobre el stock mínimo'}
      actions={manage && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><PackagePlus size={20} strokeWidth={1.75} aria-hidden />Nuevo producto</button>}>
      <div>
        <label className="visually-hidden" htmlFor="inv-sede">Sede</label>
        <select id="inv-sede" className="input" value={sede} onChange={(e) => setSede(e.target.value)}>
          <option value="">Todas las sedes</option>
          {sedes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {items === null ? <ul className="stock" aria-busy="true">{[0, 1, 2].map((i) => <li key={i} className="stock-row stock-row--ghost" />)}</ul>
        : rows.length === 0 ? (
          <div className="empty"><p>Todavía no hay productos</p>
            {manage && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><PackagePlus size={20} strokeWidth={1.75} aria-hidden />Crear producto</button>}</div>
        ) : (
          <ul className="stock" data-motion>
            {rows.map(({ item, quantity, low, lowIn }) => (
              <li key={item.id}>
                <button type="button" className="stock-row" data-low={(low && !!sede) || undefined} data-lowsome={low || undefined} onClick={() => setOpen(item)}>
                  <span className="stock-row__main">
                    <span className="stock-row__name">{item.name}</span>
                    <span className="stock-row__meta">{low ? <span className="chip chip--low">{sede ? 'Stock bajo' : `Bajo en ${lowIn.join(', ')}`}</span> : `Mínimo ${qty(item.min_stock)}`}{item.sku && <span className="num"> · {item.sku}</span>}</span>
                  </span>
                  <span className="stock-row__qty"><span className="num">{qty(quantity)}</span><small>{item.unit}</small></span>
                </button>
              </li>
            ))}
          </ul>
        )}

      {open && <ItemSheet item={open} sedes={sedes} stock={stock.filter((s) => s.item_id === open.id)} sedeId={sede} manage={manage} onClose={() => setOpen(null)} />}
      {creating && <ProductoDialog open onClose={() => setCreating(false)} />}
    </Page>
  )
}

interface Mov { id: string; delta: number; reason: string; note: string | null; created_at: string; sede: { name: string } | null }

function ItemSheet({ item, sedes, stock, sedeId, manage, onClose }: { item: Item; sedes: Sede[]; stock: StockRow[]; sedeId: string; manage: boolean; onClose: () => void }) {
  const [limit, setLimit] = useState(3)
  const [movs, setMovs] = useState<Mov[]>([])
  const [moving, setMoving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => onChanged('inventory', () => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let alive = true
    supabase.from('inventory_movements').select('id, delta, reason, note, created_at, sede:sedes(name)')
      .eq('item_id', item.id).order('created_at', { ascending: false }).limit(limit + 1)
      .then(({ data }) => { if (alive) setMovs((data ?? []) as unknown as Mov[]) })
    return () => { alive = false }
  }, [item.id, limit, version])

  return (
    <Modal open title={item.name} onClose={onClose}>
      <section aria-label="Stock por sede">
        <ul className="mini-list">
          {sedes.map((s) => {
            const r = stock.find((x) => x.sede_id === s.id)
            return (
              <li key={s.id}>
                <span>{s.name}</span>
                <span className="stock-cell">{r?.low && <span className="chip chip--low">Stock bajo</span>}<span className="num strong">{qty(r?.quantity ?? 0)}</span> <span className="muted small">{item.unit}</span></span>
              </li>
            )
          })}
        </ul>
        <p className="muted small">Mínimo por sede: <span className="num">{qty(item.min_stock)}</span> {item.unit} · Costo <span className="num">{clp(item.cost)}</span>{item.sku && <> · SKU <span className="num">{item.sku}</span></>}</p>
        {manage && (
          <div className="actions-wrap">
            <button type="button" className="btn btn-primary" onClick={() => setMoving(true)}><ArrowLeftRight size={20} strokeWidth={1.75} aria-hidden />Registrar movimiento</button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}><Pencil size={18} strokeWidth={1.75} aria-hidden />Editar producto</button>
          </div>
        )}
      </section>
      <section aria-label="Movimientos">
        <h3 className="section-title">Movimientos</h3>
        {movs.length === 0 ? <p className="muted">Sin movimientos todavía.</p> : (
          <ul className="mini-list">
            {movs.slice(0, limit).map((m) => (
              <li key={m.id}>
                <span>{REASON[m.reason] ?? m.reason} · {m.sede?.name}<br /><span className="small muted">{longDate(toISODate(new Date(m.created_at)))}{m.note && ` · ${m.note}`}</span></span>
                <span className="num strong" data-sign={m.delta > 0 ? 'in' : 'out'}>{m.delta > 0 ? '+' : '−'}{qty(Math.abs(m.delta))}</span>
              </li>
            ))}
          </ul>
        )}
        {movs.length > limit && <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + 10)}>Mostrar más</button>}
      </section>
      {moving && <MovimientoDialog open item={item} sedes={sedes} sedeId={sedeId} onClose={() => setMoving(false)} />}
      {editing && <ProductoDialog open item={item} onClose={() => setEditing(false)} />}
    </Modal>
  )
}
