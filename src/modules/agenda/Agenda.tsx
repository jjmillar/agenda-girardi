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
import { Toggle } from '../../ui/Toggle'
import { dateWithYear, giftStatus, normCode } from '../servicios/giftcardData'
import './agenda.css'

const SELECT = 'id, starts_at, ends_at, status, price, notes, payment_method, gift_card_id, gift_card_amount, gift_card:gift_cards(code), client:clients(id, first_names, last_name_p), service:services(id, name, color), professional:professionals(id, full_name), sede:sedes(id, name)'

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

type GiftHit = { id: string; code: string; amount: number; balance: number; expires_on: string; voided_at: string | null }
/** «gg 7kqm 4hxt» → «GG-7KQM-4HXT»; null si no tiene la forma de un código. */
const asGiftCode = (s: string) => { const n = normCode(s); return n.length === 10 && n.startsWith('GG') ? `GG-${n.slice(2, 6)}-${n.slice(6)}` : null }

/** Detalle de la cita en el lugar: cambiar estado sin salir de la agenda. */
function AppointmentSheet({ appt, onClose }: { appt: Appointment; onClose: () => void }) {
  const [status, setStatus] = useState<Status>(appt.status)
  const [payment, setPayment] = useState<PaymentMethod | ''>(appt.payment_method ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // S5: pagar con giftcard al completar. La base valida y descuenta; aquí solo se busca y se muestra.
  const [useGift, setUseGift] = useState(false)
  const [code, setCode] = useState('')
  const [gift, setGift] = useState<GiftHit | null>(null)
  const [giftMsg, setGiftMsg] = useState('')
  const [looking, setLooking] = useState(false)
  const applied = gift ? Math.min(gift.balance, appt.price) : 0
  const rest = appt.price - applied

  async function lookup() {
    setGift(null)
    const c = asGiftCode(code)
    if (!c) { setGiftMsg('El código tiene la forma GG-XXXX-XXXX'); return }
    setCode(c)
    setLooking(true)
    setGiftMsg('')
    const { data } = await supabase.from('gift_cards').select('id, code, amount, balance, expires_on, voided_at').eq('code', c).maybeSingle()
    setLooking(false)
    const g = data as GiftHit | null
    if (!g) { setGiftMsg('No encontramos esa giftcard. Revisa el código.'); return }
    const st = giftStatus(g)
    if (st === 'anulada') setGiftMsg('Esta giftcard está anulada.')
    else if (st === 'agotada') setGiftMsg('Esta giftcard ya no tiene saldo.')
    else if (st === 'vencida') setGiftMsg(`Esta giftcard venció el ${dateWithYear(g.expires_on)}.`)
    else setGift(g)
  }

  async function pay(method: PaymentMethod | '') {
    const prev = payment
    setPayment(method)
    setError('')
    const { error: err } = await supabase.from('appointments').update({ payment_method: method || null }).eq('id', appt.id)
    if (err) { setPayment(prev); setError(citaError(err)); return }
    notifyChanged('appointments')
  }

  async function move(to: Status) {
    if (to === 'completada' && useGift && !gift) { setError('Busca una giftcard válida o desactiva «Pagar con giftcard»'); return }
    setBusy(true)
    setError('')
    // C2: al completar, el medio de pago viaja con el estado para que el ingreso nazca completo.
    // S5: y la giftcard con el monto a descontar; la base lo descuenta en la misma escritura.
    const values = to === 'completada'
      ? { status: to, payment_method: payment || null, ...(useGift && gift ? { gift_card_id: gift.id, gift_card_amount: applied } : {}) }
      : { status: to }
    const { error: err } = await supabase.from('appointments').update(values).eq('id', appt.id)
    setBusy(false)
    if (err) { setError(citaError(err)); return }
    setStatus(to)
    notifyChanged('appointments')
    if (to === 'completada') notifyChanged('inventory')
    if (useGift || appt.gift_card_id) notifyChanged('giftcards')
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
        {appt.status === 'completada' && status === 'completada' && appt.gift_card_id && (
          <div><dt>Giftcard</dt><dd className="num">{appt.gift_card?.code ?? 'Giftcard'} · −{clp(appt.gift_card_amount ?? 0)}</dd></div>
        )}
      </dl>
      {status !== 'completada' && status !== 'anulada' && (
        <div className="gift-pay">
          <Toggle label="Pagar con giftcard" hint="Se descuenta del saldo al completar la cita" checked={useGift} disabled={busy}
            onChange={(v) => { setUseGift(v); setError('') }} />
          {useGift && (
            <>
              <div className="gift-pay__row">
                <div className="field">
                  <label htmlFor={`gc-code-${appt.id}`}>Código de la giftcard</label>
                  <input id={`gc-code-${appt.id}`} className="input num" autoComplete="off" autoCapitalize="characters" spellCheck={false}
                    placeholder="GG-XXXX-XXXX" maxLength={20} value={code}
                    onChange={(e) => { setCode(e.target.value); setGift(null); setGiftMsg('') }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void lookup() } }} />
                </div>
                <button type="button" className="btn btn-ghost" disabled={looking || busy} onClick={lookup}>Buscar giftcard</button>
              </div>
              {giftMsg && <p className="small gift-pay__bad" role="status">{giftMsg}</p>}
              {gift && (
                <div className="gift-pay__ok" role="status">
                  <p><strong className="num">{gift.code}</strong> · Saldo <span className="num">{clp(gift.balance)}</span> · vence el {dateWithYear(gift.expires_on)}</p>
                  <p className="strong">{`Se descuentan ${clp(applied)} de la giftcard.`}</p>
                  <p>{rest > 0 ? `Quedan ${clp(rest)} por pagar con el medio de pago.` : 'La giftcard cubre toda la cita.'}</p>
                </div>
              )}
            </>
          )}
        </div>
      )}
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
      {status === 'completada' && <p className="muted small">{(useGift && gift) || appt.gift_card_id
        ? 'Los insumos del servicio se descontaron del inventario de la sede. En Contabilidad quedó solo lo que no cubrió la giftcard (la giftcard se contó al venderla).'
        : 'Los insumos del servicio se descontaron del inventario de la sede y el ingreso quedó en Contabilidad.'}</p>}
    </Modal>
  )
}

