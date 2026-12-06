import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { usePersisted } from '../../lib/persist'
import { notifyChanged, onChanged } from '../../lib/events'
import { clp, longDate, toISODate } from '../../lib/dates'
import { PAYMENT_LABEL } from '../../lib/payments'
import { Page } from '../../shell/Page'
import { Modal } from '../../ui/Modal'
import { DevolucionesSection } from '../devoluciones/Devoluciones'
import { MovimientoContableDialog } from './MovimientoContableDialog'
import { addMonths, monthLabel, monthName, signed, thisMonth, type Entry } from './types'
import './contabilidad.css'

type Sede = { id: string; name: string }
type Names = Record<string, string>

const totals = (rows: Entry[]) => {
  const live = rows.filter((e) => !e.voided_at)
  const ingresos = live.filter((e) => e.kind === 'ingreso').reduce((a, e) => a + e.amount, 0)
  const gastos = live.filter((e) => e.kind === 'egreso').reduce((a, e) => a + e.amount, 0)
  return { ingresos, gastos, resultado: ingresos - gastos }
}

/** C2: ingresos y gastos del mes, y las devoluciones (D1). Solo CEO y Owner (la base lo impone; aquí solo se oculta). */
export function Contabilidad() {
  const { can } = useAuth()
  const allowed = can('accounting')
  const [month, setMonth] = usePersisted('contabilidad.mes', thisMonth())
  const [sede, setSede] = usePersisted('contabilidad.sede', '')
  const [sedes, setSedes] = useState<Sede[]>([])
  const [names, setNames] = useState<Names>({})
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [limit, setLimit] = useState(3)
  const [open, setOpen] = useState<Entry | null>(null)
  const [creating, setCreating] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => onChanged('accounting', () => setVersion((v) => v + 1)), [])
  useEffect(() => onChanged('appointments', () => setVersion((v) => v + 1)), [])
  useEffect(() => {
    if (!allowed) return
    let alive = true
    Promise.all([
      supabase.from('sedes').select('id, name').order('name'),
      supabase.from('staff').select('user_id, full_name'),
    ]).then(([s, st]) => {
      if (!alive) return
      setSedes((s.data ?? []) as Sede[])
      setNames(Object.fromEntries(((st.data ?? []) as { user_id: string; full_name: string }[]).map((p) => [p.user_id, p.full_name])))
    })
    return () => { alive = false }
  }, [allowed])
  useEffect(() => {
    if (!allowed) return
    let alive = true
    // El mes elegido y el anterior, para comparar.
    supabase.from('accounting_entries')
      .select('id, kind, amount, category, occurred_on, sede_id, method, note, source, created_by, created_at, voided_at, voided_by, void_reason')
      .gte('occurred_on', `${addMonths(month, -1)}-01`).lt('occurred_on', `${addMonths(month, 1)}-01`)
      .order('occurred_on', { ascending: false }).order('created_at', { ascending: false })
      .then(({ data }) => { if (alive) setEntries((data ?? []) as Entry[]) })
    return () => { alive = false }
  }, [allowed, month, version])

  const pickMonth = (m: string) => { setMonth(m); setLimit(3) }
  const pickSede = (id: string) => { setSede(id); setLimit(3) }
  const prev = addMonths(month, -1)
  const inSede = useMemo(() => (entries ?? []).filter((e) => !sede || e.sede_id === sede), [entries, sede])
  const current = useMemo(() => inSede.filter((e) => e.occurred_on.startsWith(month))
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at)), [inSede, month])
  const now = totals(current)
  const before = totals(inSede.filter((e) => e.occurred_on.startsWith(prev)))
  const byCategory = useMemo(() => {
    const m = new Map<string, { kind: Entry['kind']; amount: number }>()
    for (const e of current) {
      if (e.voided_at) continue
      const k = `${e.kind}:${e.category}`
      m.set(k, { kind: e.kind, amount: (m.get(k)?.amount ?? 0) + e.amount })
    }
    return [...m.entries()].map(([k, v]) => ({ category: k.split(':')[1], ...v }))
      .sort((a, b) => (a.kind === b.kind ? b.amount - a.amount : a.kind === 'ingreso' ? -1 : 1))
  }, [current])
  const scale = Math.max(now.ingresos, now.gastos, 1)
  const sedeName = (id: string | null) => (id ? sedes.find((s) => s.id === id)?.name ?? '—' : 'General')

  if (!allowed) return <Navigate to="/" replace />

  return (
    <Page title="Contabilidad" sub={monthLabel(month)}
      actions={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={20} strokeWidth={1.75} aria-hidden />Nuevo movimiento</button>}>
      <div className="day-bar day-bar--month">
        <button type="button" className="icon-btn" aria-label="Mes anterior" onClick={() => pickMonth(addMonths(month, -1))}>
          <ChevronLeft size={24} strokeWidth={1.75} aria-hidden />
        </button>
        <input type="month" className="input num day-bar__date" aria-label="Elegir mes" value={month}
          onChange={(e) => e.target.value && pickMonth(e.target.value)} />
        <button type="button" className="icon-btn" aria-label="Mes siguiente" onClick={() => pickMonth(addMonths(month, 1))}>
          <ChevronRight size={24} strokeWidth={1.75} aria-hidden />
        </button>
        <label className="visually-hidden" htmlFor="books-sede-filter">Sede</label>
        <select id="books-sede-filter" className="input day-bar__sede" value={sede} onChange={(e) => pickSede(e.target.value)}>
          <option value="">Todas las sedes</option>
          {sedes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {/* S5: en escritorio, el resumen a la izquierda (fijo) y las listas a la derecha; en móvil, el mismo orden en una columna. */}
      <div className="books-grid">
        <div className="books-side">
          <section className="ledger" aria-label="Resumen del mes" aria-busy={entries === null || undefined}>
            <dl className="ledger__rows">
              <div><dt>Ingresos</dt><dd className="num" data-testid="ingresos">{clp(now.ingresos)}</dd></div>
              <div><dt>Gastos</dt><dd className="num" data-testid="gastos">{clp(now.gastos)}</dd></div>
              <div className="ledger__total" data-negative={now.resultado < 0 || undefined}>
                <dt>Resultado</dt><dd className="num" data-testid="resultado">{signed(now.resultado, clp)}</dd>
              </div>
            </dl>
            <p className="ledger__prev small muted">
              En {monthName(prev)}: ingresos <span className="num">{clp(before.ingresos)}</span> · gastos <span className="num">{clp(before.gastos)}</span> · resultado <span className="num">{signed(before.resultado, clp)}</span>
            </p>
          </section>

          <section className="books-block" aria-label="Por categoría">
            <h2 className="books-block__title">Por categoría</h2>
            {byCategory.length === 0 ? <p className="muted">Sin movimientos este mes.</p> : (
              <ul className="cats">
                {byCategory.map((c) => (
                  <li key={`${c.kind}${c.category}`} className="cat" data-kind={c.kind}>
                    <span className="cat__name">{c.category}</span>
                    <span className="cat__amount num">{c.kind === 'egreso' ? `−${clp(c.amount)}` : clp(c.amount)}</span>
                    <span className="cat__bar" aria-hidden><span style={{ width: `${Math.max(2, (c.amount / scale) * 100)}%` }} /></span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="books-main">
          <section className="books-block" aria-label="Movimientos">
            <h2 className="books-block__title">Movimientos</h2>
            {entries === null ? <ul className="moves" aria-busy="true">{[0, 1, 2].map((i) => <li key={i} className="move move--ghost" />)}</ul>
              : current.length === 0 ? (
                <div className="empty"><p>Todavía no hay movimientos en {monthName(month)}</p>
                  <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={20} strokeWidth={1.75} aria-hidden />Registrar el primero</button></div>
              ) : (
                <ul className="moves">
                  {current.slice(0, limit).map((e) => (
                    <li key={e.id}>
                      <button type="button" className="move" data-voided={!!e.voided_at || undefined} onClick={() => setOpen(e)}>
                        <span className="move__main">
                          <span className="move__name">{e.category}{e.voided_at && <span className="chip chip--void">Anulado</span>}</span>
                          <span className="move__meta">{longDate(e.occurred_on)} · {sedeName(e.sede_id)}{e.method && ` · ${PAYMENT_LABEL[e.method]}`}</span>
                        </span>
                        <span className="move__amount num" data-kind={e.kind}>{e.kind === 'egreso' ? `−${clp(e.amount)}` : `+${clp(e.amount)}`}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            {current.length > limit && <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + 10)}>Mostrar más</button>}
          </section>

          <DevolucionesSection />
        </div>
      </div>

      {open && <EntrySheet entry={open} names={names} sedeName={sedeName} onClose={() => setOpen(null)} />}
      {creating && <MovimientoContableDialog open sedeId={sede} onClose={() => setCreating(false)} />}
    </Page>
  )
}

const ORIGIN = { manual: 'Registrado a mano', cita: 'Cita completada', devolucion: 'Devolución pagada', giftcard: 'Venta de giftcard' }

function EntrySheet({ entry: e, names, sedeName, onClose }: { entry: Entry; names: Names; sedeName: (id: string | null) => string; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [voided, setVoided] = useState(!!e.voided_at)

  async function voidIt() {
    if (!reason.trim()) { setError('Escribe por qué lo anulas'); return }
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('void_accounting_entry', { p_entry: e.id, p_reason: reason.trim() })
    setBusy(false)
    if (err) { setError(err.code === '42501' ? 'No tienes permiso para esto' : err.message || 'No se pudo anular.'); return }
    setVoided(true)
    notifyChanged('accounting')
  }

  return (
    <Modal open title={e.category} onClose={onClose}>
      {error && <p className="alert" role="alert">{error}</p>}
      <dl className="facts">
        <div><dt>Monto</dt><dd className="num strong">{e.kind === 'egreso' ? `−${clp(e.amount)}` : `+${clp(e.amount)}`}</dd></div>
        <div><dt>Fecha</dt><dd>{longDate(e.occurred_on)}</dd></div>
        <div><dt>Sede</dt><dd>{sedeName(e.sede_id)}</dd></div>
        <div><dt>Medio de pago</dt><dd>{e.method ? PAYMENT_LABEL[e.method] : 'Sin indicar'}</dd></div>
        {e.note && <div><dt>Nota</dt><dd>{e.note}</dd></div>}
        <div><dt>Origen</dt><dd>{ORIGIN[e.source]}</dd></div>
        <div><dt>Registrado por</dt><dd>{(e.created_by && names[e.created_by]) || '—'}</dd></div>
        {e.voided_at && (
          <div><dt>Anulado</dt><dd>{(e.voided_by && names[e.voided_by]) || '—'} · {longDate(toISODate(new Date(e.voided_at)))}{e.void_reason && ` · ${e.void_reason}`}</dd></div>
        )}
      </dl>
      {voided ? (!e.voided_at && <p className="muted">Movimiento anulado. Ya no suma en el resumen.</p>)
        : e.source === 'cita' ? <p className="muted small">Este ingreso se anula desde la cita, deshaciendo «Completada».</p>
        : e.source === 'devolucion' ? <p className="muted small">Este gasto viene de una devolución pagada.</p>
        : e.source === 'giftcard' ? <p className="muted small">Este ingreso se anula desde la giftcard: solo el CEO, en Servicios.</p>
        : (
          <div className="form-grid">
            <div className="field">
              <label htmlFor={`void-${e.id}`}>Motivo de la anulación</label>
              <input id={`void-${e.id}`} className="input" maxLength={300} placeholder="Ej.: monto equivocado" value={reason} onChange={(ev) => setReason(ev.target.value)} />
            </div>
            <button type="button" className="btn btn-ghost btn-danger" disabled={busy} onClick={voidIt}>{busy ? 'Anulando…' : 'Anular movimiento'}</button>
          </div>
        )}
    </Modal>
  )
}
