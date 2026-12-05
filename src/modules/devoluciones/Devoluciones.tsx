import { Pencil, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { usePersisted } from '../../lib/persist'
import { notifyChanged, onChanged } from '../../lib/events'
import { clp, longDate, todayISO, toISODate } from '../../lib/dates'
import { PAYMENT_LABEL, PAYMENT_METHODS, type PaymentMethod } from '../../lib/payments'
import { Page } from '../../shell/Page'
import { Modal } from '../../ui/Modal'
import { DevolucionDialog } from './DevolucionDialog'
import { REFUND_SELECT, REFUND_STATUS, type Refund, type RefundStatus } from './types'
import './devoluciones.css'

type Names = Record<string, string>
const day = (ts: string) => longDate(toISODate(new Date(ts)))
const pendingLabel = (n: number) => (n ? `${n} ${n === 1 ? 'pendiente' : 'pendientes'}` : 'Sin casos pendientes')

/** Casos, nombres del equipo y sedes; se recarga cuando cambia una devolución. */
function useRefunds() {
  const [rows, setRows] = useState<Refund[] | null>(null)
  const [names, setNames] = useState<Names>({})
  const [sedes, setSedes] = useState<Record<string, string>>({})
  const [version, setVersion] = useState(0)

  useEffect(() => onChanged('refunds', () => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('refunds').select(REFUND_SELECT).order('created_at', { ascending: false }),
      supabase.from('staff').select('user_id, full_name'),
      supabase.from('sedes').select('id, name'),
    ]).then(([r, st, s]) => {
      if (!alive) return
      setRows((r.data ?? []) as Refund[])
      setNames(Object.fromEntries(((st.data ?? []) as { user_id: string; full_name: string }[]).map((p) => [p.user_id, p.full_name])))
      setSedes(Object.fromEntries(((s.data ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name])))
    })
    return () => { alive = false }
  }, [version])

  const pending = (rows ?? []).filter((r) => r.status === 'pendiente').length
  return { rows, names, sedes, pending }
}

/** C3: casos de devolución para quien no tiene Contabilidad. CEO y Owner los ven dentro de Contabilidad (D1). */
export function Devoluciones() {
  const { can } = useAuth()
  const data = useRefunds()
  const [creating, setCreating] = useState(false)
  if (can('accounting')) return <Navigate to="/contabilidad" replace />

  return (
    <Page title="Devoluciones" sub={data.rows === null ? 'Cargando…' : pendingLabel(data.pending)}
      actions={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={20} strokeWidth={1.75} aria-hidden />Nueva devolución</button>}>
      <RefundCases {...data} onCreate={() => setCreating(true)} />
      {creating && <DevolucionDialog open onClose={() => setCreating(false)} />}
    </Page>
  )
}

/** D1: la misma gestión de casos, como sección de la página de Contabilidad. */
export function DevolucionesSection() {
  const data = useRefunds()
  const [creating, setCreating] = useState(false)

  return (
    <section className="books-block refunds-block" aria-labelledby="refunds-title">
      <div className="refunds-block__head">
        <div className="refunds-block__titles">
          <h2 id="refunds-title" className="books-block__title">Devoluciones</h2>
          <p className="small muted">{data.rows === null ? 'Cargando…' : pendingLabel(data.pending)}</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => setCreating(true)}><Plus size={20} strokeWidth={1.75} aria-hidden />Nueva devolución</button>
      </div>
      <RefundCases {...data} paged onCreate={() => setCreating(true)} />
      {creating && <DevolucionDialog open onClose={() => setCreating(false)} />}
    </section>
  )
}

interface CasesProps { rows: Refund[] | null; names: Names; sedes: Record<string, string>; paged?: boolean; onCreate: () => void }

function RefundCases({ rows, names, sedes, paged, onCreate }: CasesProps) {
  const [estado, setEstado] = usePersisted<'' | RefundStatus>('devoluciones.estado', '')
  const [openId, setOpenId] = useState<string | null>(null)
  const [limit, setLimit] = useState(3)

  // Pendientes primero; dentro de cada grupo, lo más reciente arriba.
  const shown = useMemo(() => (rows ?? []).filter((r) => !estado || r.status === estado)
    .sort((a, b) => Number(b.status === 'pendiente') - Number(a.status === 'pendiente') || b.created_at.localeCompare(a.created_at)), [rows, estado])
  const visible = paged ? shown.slice(0, limit) : shown
  const open = rows?.find((r) => r.id === openId) ?? null
  const who = (id: string | null) => (id && names[id]) || 'alguien del equipo'

  return (
    <>
      <div>
        <label className="visually-hidden" htmlFor="rf-filter">Estado</label>
        <select id="rf-filter" className="input" value={estado} onChange={(e) => { setEstado(e.target.value as '' | RefundStatus); setLimit(3) }}>
          <option value="">Todos los casos</option>
          {(Object.keys(REFUND_STATUS) as RefundStatus[]).map((s) => <option key={s} value={s}>{REFUND_STATUS[s]}s</option>)}
        </select>
      </div>

      {rows === null ? <ul className="refunds" aria-busy="true">{[0, 1].map((i) => <li key={i} className="refund refund--ghost" />)}</ul>
        : shown.length === 0 ? (
          <div className="empty"><p>{estado ? `No hay casos ${REFUND_STATUS[estado].toLowerCase()}s` : 'Todavía no hay devoluciones'}</p>
            {!estado && <button type="button" className="btn btn-primary" onClick={onCreate}><Plus size={20} strokeWidth={1.75} aria-hidden />Crear caso</button>}</div>
        ) : (
          <ul className="refunds">
            {visible.map((r) => (
              <li key={r.id}>
                <button type="button" className="refund" data-status={r.status} onClick={() => setOpenId(r.id)}>
                  <span className="refund__top">
                    <span className="refund__name">{r.contact_name}</span>
                    <span className="refund__amount num">{clp(r.amount)}</span>
                  </span>
                  <span className="refund__reason">{r.reason}</span>
                  <span className="refund__foot">
                    <span className="chip" data-refund={r.status}>{REFUND_STATUS[r.status]}</span>
                    <span className="refund__by">Creada por {who(r.created_by)} · {day(r.created_at)}</span>
                    {r.decided_by && <span className="refund__by">Resuelta por {who(r.decided_by)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      {paged && shown.length > limit && <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + 10)}>Mostrar más</button>}

      {open && <RefundSheet refund={open} names={names} sede={open.sede_id ? sedes[open.sede_id] : undefined} onClose={() => setOpenId(null)} />}
    </>
  )
}

interface Note { id: string; body: string; author: string | null; created_at: string }

function RefundSheet({ refund: r, names, sede, onClose }: { refund: Refund; names: Names; sede?: string; onClose: () => void }) {
  const { can } = useAuth()
  const decide = can('refunds.decide')
  const [notes, setNotes] = useState<Note[]>([])
  const [limit, setLimit] = useState(3)
  const [note, setNote] = useState('')
  const [evaluation, setEvaluation] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('transferencia')
  const [paidOn, setPaidOn] = useState(todayISO())
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const name = (id: string | null) => (id && names[id]) || '—'

  useEffect(() => {
    let alive = true
    supabase.from('refund_notes').select('id, body, author, created_at').eq('refund_id', r.id)
      .order('created_at', { ascending: false }).limit(limit + 1)
      .then(({ data }) => { if (alive) setNotes((data ?? []) as Note[]) })
    return () => { alive = false }
  }, [r.id, limit, version])

  const fail = (err: { code?: string; message?: string }) =>
    setError(err.code === '42501' ? 'No tienes permiso para esto' : err.message || 'No se pudo guardar.')

  async function addNote() {
    if (!note.trim()) { setError('Escribe la nota'); return }
    setBusy(true)
    setError('')
    const { error: err } = await supabase.from('refund_notes').insert({ refund_id: r.id, body: note.trim() })
    setBusy(false)
    if (err) { fail(err); return }
    setNote('')
    setVersion((v) => v + 1)
  }

  async function rpc(fn: 'decide_refund' | 'mark_refund_paid', args: Record<string, unknown>) {
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc(fn, args)
    setBusy(false)
    if (err) { fail(err); return }
    notifyChanged('refunds')
    if (fn === 'mark_refund_paid') notifyChanged('accounting')
  }

  return (
    <Modal open title={r.contact_name} onClose={onClose} wide>
      {error && <p className="alert" role="alert">{error}</p>}
      <dl className="facts">
        <div><dt>Monto</dt><dd className="num strong">{clp(r.amount)}</dd></div>
        <div><dt>Estado</dt><dd><span className="chip" data-refund={r.status}>{REFUND_STATUS[r.status]}</span></dd></div>
        <div><dt>Contacto</dt><dd className="refund-contact">
          {r.contact_phone ? <a className="num" href={`tel:${r.contact_phone.replace(/\s/g, '')}`}>{r.contact_phone}</a> : <span className="muted">Sin teléfono</span>}
          {r.contact_email && <a href={`mailto:${r.contact_email}`}>{r.contact_email}</a>}
        </dd></div>
        {sede && <div><dt>Sede</dt><dd>{sede}</dd></div>}
        <div><dt>Motivo</dt><dd>{r.reason}</dd></div>
        {r.details && <div><dt>Detalle</dt><dd className="pre">{r.details}</dd></div>}
        <div><dt>Creada por</dt><dd>{name(r.created_by)} · {day(r.created_at)}</dd></div>
        {r.decided_by && <div><dt>Resuelta por</dt><dd>{name(r.decided_by)}{r.decided_at && ` · ${day(r.decided_at)}`}</dd></div>}
        {r.decision_note && <div><dt>Evaluación</dt><dd>{r.decision_note}</dd></div>}
        {r.status === 'pagada' && <div><dt>Pagada</dt><dd>{r.paid_on && longDate(r.paid_on)}{r.paid_method && ` · ${PAYMENT_LABEL[r.paid_method]}`} · {name(r.paid_by)}</dd></div>}
      </dl>

      {r.status === 'pendiente' && (decide ? (
        <section className="decide" aria-label="Decisión">
          <div className="field">
            <label htmlFor={`ev-${r.id}`}>Evaluación</label>
            <textarea id={`ev-${r.id}`} className="input" rows={2} maxLength={1000} placeholder="¿Corresponde según las políticas?" value={evaluation} onChange={(e) => setEvaluation(e.target.value)} />
          </div>
          <div className="actions-wrap">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => rpc('decide_refund', { p_refund: r.id, p_approve: true, p_note: evaluation.trim() })}>Corresponde</button>
            <button type="button" className="btn btn-ghost btn-danger" disabled={busy} onClick={() => rpc('decide_refund', { p_refund: r.id, p_approve: false, p_note: evaluation.trim() })}>No corresponde</button>
          </div>
        </section>
      ) : <p className="muted small">Solo el CEO decide si corresponde. Mientras tanto, deja aquí el seguimiento.</p>)}

      {r.status === 'aprobada' && (decide ? (
        <section className="decide" aria-label="Pago">
          <div className="form-row">
            <div className="field">
              <label htmlFor={`pm-${r.id}`}>Medio de pago</label>
              <select id={`pm-${r.id}`} className="input" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABEL[m]}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`pd-${r.id}`}>Fecha de pago</label>
              <input id={`pd-${r.id}`} type="date" className="input num" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
            </div>
          </div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => rpc('mark_refund_paid', { p_refund: r.id, p_method: method, p_paid_on: paidOn })}>Marcar pagada</button>
          <p className="muted small">Al marcarla pagada se resta en Contabilidad como gasto de Devoluciones.</p>
        </section>
      ) : <p className="muted small">Aprobada. El CEO la marcará como pagada.</p>)}

      {r.status === 'pendiente' && (
        <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}><Pencil size={18} strokeWidth={1.75} aria-hidden />Editar caso</button>
      )}

      <section className="followup" aria-label="Seguimiento">
        <h3 className="followup__title">Seguimiento</h3>
        {notes.length === 0 ? <p className="muted">Sin notas todavía.</p> : (
          <ul className="followup__list">
            {notes.slice(0, limit).map((n) => (
              <li key={n.id}>
                <p className="pre">{n.body}</p>
                <span className="small muted">{name(n.author)} · {day(n.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
        {notes.length > limit && <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + 10)}>Mostrar más</button>}
        <div className="field">
          <label htmlFor={`nn-${r.id}`}>Nueva nota</label>
          <textarea id={`nn-${r.id}`} className="input" rows={2} maxLength={2000} placeholder="Llamadas, acuerdos, lo que revisaste…" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={addNote}>Agregar nota</button>
      </section>

      {editing && <DevolucionDialog open refund={r} onClose={() => setEditing(false)} />}
    </Modal>
  )
}
