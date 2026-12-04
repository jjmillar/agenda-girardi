import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { usePersisted } from '../../lib/persist'
import { addDays, clp, dayRange, longDate, relativeDay, timeHM, toISODate, todayISO } from '../../lib/dates'
import { notifyChanged, onChanged } from '../../lib/events'
import { Page } from '../../shell/Page'
import { Modal } from '../../ui/Modal'
import { CitaDialog } from './CitaDialog'
import { citaError } from './citaError'
import { PAYMENT_LABEL, PAYMENT_METHODS, type PaymentMethod } from '../../lib/payments'
import { clientName, STATUS_LABEL, type Appointment, type Status } from './types'
import './agenda.css'

const SELECT = 'id, starts_at, ends_at, status, price, notes, payment_method, client:clients(id, first_names, last_name_p), service:services(id, name, color), professional:professionals(id, full_name), sede:sedes(id, name)'

/** S1: la app abre en la agenda del día, en lista. Fecha en sesión (una app recién abierta vuelve a hoy). */
export function Agenda() {
  const [date, setDate] = usePersisted('agenda.date', todayISO(), 'session')
  const [sede, setSede] = usePersisted('agenda.sede', '')
  const [sedes, setSedes] = useState<{ id: string; name: string }[]>([])
  const [loaded, setLoaded] = useState<{ key: string; items: Appointment[] } | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<Appointment | null>(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    supabase.from('sedes').select('id, name').eq('active', true).order('name')
      .then(({ data }) => setSedes((data ?? []) as { id: string; name: string }[]))
  }, [])

  const [version, setVersion] = useState(0)
  useEffect(() => onChanged('appointments', () => setVersion((v) => v + 1)), [])

  useEffect(() => {
    let alive = true
    const key = `${date}|${sede}`
    const [from, to] = dayRange(date)
    let q = supabase.from('appointments').select(SELECT).gte('starts_at', from).lt('starts_at', to)
    if (sede) q = q.eq('sede_id', sede)
    q.order('starts_at').then(({ data, error: err }) => {
      if (!alive) return
      setError(err ? 'No se pudo cargar la agenda. Revisa tu conexión.' : '')
      if (!err) setLoaded({ key, items: (data ?? []) as unknown as Appointment[] })
    })
    return () => { alive = false }
  }, [date, sede, version])

  const items = loaded?.key === `${date}|${sede}` ? loaded.items : null

  const today = todayISO()
  const active = items?.filter((a) => a.status !== 'anulada') ?? []

  return (
    <Page
      title={relativeDay(date)}
      sub={<>{longDate(date)}{items && active.length > 0 && <> · <span className="num">{active.length}</span> {active.length === 1 ? 'cita' : 'citas'}</>}</>}
      actions={date !== today && <button type="button" className="btn btn-ghost" onClick={() => setDate(today)} aria-label="Ir a hoy">Hoy</button>}
    >
      <div className="day-bar">
        <button type="button" className="icon-btn" aria-label="Día anterior" onClick={() => setDate(addDays(date, -1))}>
          <ChevronLeft size={24} strokeWidth={1.75} aria-hidden />
        </button>
        <input type="date" className="input num day-bar__date" aria-label="Elegir día" value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button type="button" className="icon-btn" aria-label="Día siguiente" onClick={() => setDate(addDays(date, 1))}>
          <ChevronRight size={24} strokeWidth={1.75} aria-hidden />
        </button>
        <label className="visually-hidden" htmlFor="agenda-sede">Sede</label>
        <select id="agenda-sede" className="input day-bar__sede" value={sede} onChange={(e) => setSede(e.target.value)}>
          <option value="">Todas las sedes</option>
          {sedes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {error && <p className="alert" role="alert">{error}</p>}

      {items === null ? (
        <ul className="appts" aria-busy="true">{[0, 1, 2].map((i) => <li key={i} className="appt appt--ghost" />)}</ul>
      ) : items.length === 0 ? (
        <div className="empty">
          <p>Sin citas para este día</p>
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <CalendarPlus size={20} strokeWidth={1.75} aria-hidden />Agendar cita
          </button>
        </div>
      ) : (
        <ul className="appts" data-motion>
          {items.map((a) => (
            <li key={a.id}>
              <button type="button" className="appt" data-status={a.status} onClick={() => setOpen(a)}
                style={a.service?.color ? { ['--svc' as string]: a.service.color } : undefined}>
                <span className="appt__time num">{timeHM(a.starts_at)}<small>{timeHM(a.ends_at)}</small></span>
                <span className="appt__client">{clientName(a.client)}</span>
                <span className="chip" data-status={a.status}>{STATUS_LABEL[a.status]}</span>
                <span className="appt__meta">
                  <span className="appt__svc"><i className="appt__dot" aria-hidden /><span>{a.service?.name}</span></span>
                  <span>{[a.professional?.full_name, !sede && a.sede?.name].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && <AppointmentSheet appt={open} onClose={() => setOpen(null)} />}
      {creating && <CitaDialog open date={date} onClose={() => setCreating(false)} />}
    </Page>
  )
}

const NEXT: Record<Status, { to: Status; label: string; primary?: boolean }[]> = {
  agendada: [{ to: 'confirmada', label: 'Confirmar', primary: true }, { to: 'completada', label: 'Completar' }, { to: 'no_asistio', label: 'No asistió' }, { to: 'anulada', label: 'Anular' }],
  confirmada: [{ to: 'completada', label: 'Completar', primary: true }, { to: 'no_asistio', label: 'No asistió' }, { to: 'anulada', label: 'Anular' }],
  completada: [{ to: 'confirmada', label: 'Deshacer completada' }],
  no_asistio: [{ to: 'agendada', label: 'Volver a agendada' }],
  anulada: [{ to: 'agendada', label: 'Reactivar' }],
}

/** Detalle de la cita en el lugar: cambiar estado sin salir de la agenda. */
function AppointmentSheet({ appt, onClose }: { appt: Appointment; onClose: () => void }) {
  const [status, setStatus] = useState<Status>(appt.status)
  const [payment, setPayment] = useState<PaymentMethod | ''>(appt.payment_method ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pay(method: PaymentMethod | '') {
    const prev = payment
    setPayment(method)
    setError('')
    const { error: err } = await supabase.from('appointments').update({ payment_method: method || null }).eq('id', appt.id)
    if (err) { setPayment(prev); setError(citaError(err)); return }
    notifyChanged('appointments')
  }

  async function move(to: Status) {
    setBusy(true)
    setError('')
    // C2: al completar, el medio de pago viaja con el estado para que el ingreso nazca completo.
    const values = to === 'completada' ? { status: to, payment_method: payment || null } : { status: to }
    const { error: err } = await supabase.from('appointments').update(values).eq('id', appt.id)
    setBusy(false)
    if (err) { setError(citaError(err)); return }
    setStatus(to)
    notifyChanged('appointments')
    if (to === 'completada') notifyChanged('inventory')
  }

  return (
    <Modal open title={clientName(appt.client)} onClose={onClose}
      more={appt.client && <Link to={`/clientes?c=${appt.client.id}`} onClick={onClose}>Para más información, ver la ficha en Clientes →</Link>}>
      {error && <p className="alert" role="alert">{error}</p>}
      <dl className="facts">
        <div><dt>Horario</dt><dd className="num">{timeHM(appt.starts_at)} a {timeHM(appt.ends_at)} · {longDate(toISODate(new Date(appt.starts_at)))}</dd></div>
        <div><dt>Servicio</dt><dd>{appt.service?.name ?? '—'} · <span className="num">{clp(appt.price)}</span></dd></div>
        <div><dt>Profesional</dt><dd>{appt.professional?.full_name ?? '—'}</dd></div>
        <div><dt>Sede</dt><dd>{appt.sede?.name ?? '—'}</dd></div>
        <div><dt>Estado</dt><dd><span className="chip" data-status={status}>{STATUS_LABEL[status]}</span></dd></div>
        {appt.notes && <div><dt>Notas</dt><dd>{appt.notes}</dd></div>}
      </dl>
      {status !== 'anulada' && (
        <div className="field">
          <label htmlFor={`pay-${appt.id}`}>Medio de pago</label>
          <select id={`pay-${appt.id}`} className="input" value={payment} disabled={busy} onChange={(e) => pay(e.target.value as PaymentMethod | '')}>
            <option value="">Sin indicar</option>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABEL[m]}</option>)}
          </select>
        </div>
      )}
      <div className="actions-wrap">
        {NEXT[status].map((n) => (
          <button key={n.to} type="button" disabled={busy} onClick={() => move(n.to)}
            className={n.primary ? 'btn btn-primary' : n.to === 'anulada' ? 'btn btn-ghost btn-danger' : 'btn btn-ghost'}>
            {n.label}
          </button>
        ))}
      </div>
      {status === 'completada' && <p className="muted small">Los insumos del servicio se descontaron del inventario de la sede y el ingreso quedó en Contabilidad.</p>}
    </Modal>
  )
}

