import { Gift, Mail, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { usePersisted } from '../../lib/persist'
import { notifyChanged, onChanged } from '../../lib/events'
import { addDays, clp, longDate, todayISO, toISODate } from '../../lib/dates'
import { PAYMENT_LABEL } from '../../lib/payments'
import { Modal } from '../../ui/Modal'
import { GiftcardDialog, GiftcardPrint, GiftcardShare, GiftcardTicket } from './GiftcardDialog'
import { dateWithYear, GIFT_SELECT, GIFT_STATUS, giftStatus, matchesGift, MOVE_LABEL, type GiftCard, type GiftMove, type GiftStatus } from './giftcardData'
import './servicios.css'

type Names = Record<string, string>
const day = (ts: string) => longDate(toISODate(new Date(ts)))

/** S8: giftcards en la página de Servicios. Vender, buscar por código o nombre, y ver el detalle en el lugar. */
export function GiftcardsSection() {
  const { can } = useAuth()
  const [rows, setRows] = useState<GiftCard[] | null>(null)
  const [names, setNames] = useState<Names>({})
  const [sedes, setSedes] = useState<Names>({})
  const [version, setVersion] = useState(0)
  const [estado, setEstado] = usePersisted<'' | GiftStatus>('giftcards.estado', '')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(3)
  const [openId, setOpenId] = useState<string | null>(null)
  const [selling, setSelling] = useState(false)

  useEffect(() => onChanged('giftcards', () => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('gift_cards').select(GIFT_SELECT).order('created_at', { ascending: false }),
      supabase.from('staff').select('user_id, full_name'),
      supabase.from('sedes').select('id, name'),
    ]).then(([g, st, s]) => {
      if (!alive) return
      setRows((g.data ?? []) as GiftCard[])
      setNames(Object.fromEntries(((st.data ?? []) as { user_id: string; full_name: string }[]).map((p) => [p.user_id, p.full_name])))
      setSedes(Object.fromEntries(((s.data ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name])))
    })
    return () => { alive = false }
  }, [version])

  const today = todayISO()
  const active = (rows ?? []).filter((g) => giftStatus(g, today) === 'activa')
  const outstanding = active.reduce((sum, g) => sum + g.balance, 0)
  // Activas primero; dentro de cada grupo, lo más reciente arriba.
  const shown = (rows ?? []).filter((g) => (!estado || giftStatus(g, today) === estado) && matchesGift(g, q))
    .sort((a, b) => Number(giftStatus(b, today) === 'activa') - Number(giftStatus(a, today) === 'activa') || b.created_at.localeCompare(a.created_at))
  const open = rows?.find((g) => g.id === openId) ?? null

  return (
    <section className="books-block gc-block" aria-labelledby="gc-title">
      <div className="gc-block__head">
        <div className="gc-block__titles">
          <h2 id="gc-title" className="books-block__title">Giftcards</h2>
          <p className="small muted">{rows === null ? 'Cargando…' : active.length
            ? <><span className="num">{active.length}</span> {active.length === 1 ? 'activa' : 'activas'} · <span className="num">{clp(outstanding)}</span> por canjear</>
            : 'Sin giftcards activas'}</p>
        </div>
        {can('create.giftcard') && <button type="button" className="btn btn-ghost" onClick={() => setSelling(true)}><Gift size={20} strokeWidth={1.75} aria-hidden />Vender giftcard</button>}
      </div>

      <div className="gc-tools">
        <div className="gc-search">
          <Search size={20} strokeWidth={1.75} aria-hidden className="gc-search__icon" />
          <input type="search" className="input gc-search__input" aria-label="Buscar giftcard" placeholder="Código o nombre"
            value={q} onChange={(e) => { setQ(e.target.value); setLimit(3) }} enterKeyHint="search" />
        </div>
        <label className="visually-hidden" htmlFor="gc-filter">Estado de la giftcard</label>
        <select id="gc-filter" className="input" value={estado} onChange={(e) => { setEstado(e.target.value as '' | GiftStatus); setLimit(3) }}>
          <option value="">Todas</option>
          {(Object.keys(GIFT_STATUS) as GiftStatus[]).map((s) => <option key={s} value={s}>{GIFT_STATUS[s]}s</option>)}
        </select>
      </div>

      {rows === null ? <ul className="gcs" aria-busy="true">{[0, 1].map((i) => <li key={i} className="gc gc--ghost" />)}</ul>
        : shown.length === 0 ? (
          <div className="empty"><p>{q.trim() ? `Sin giftcards para «${q.trim()}»` : estado ? `No hay giftcards ${GIFT_STATUS[estado].toLowerCase()}s` : 'Todavía no se vende ninguna giftcard'}</p>
            {!q.trim() && !estado && can('create.giftcard') && <button type="button" className="btn btn-primary" onClick={() => setSelling(true)}><Gift size={20} strokeWidth={1.75} aria-hidden />Vender la primera</button>}</div>
        ) : (
          <ul className="gcs">
            {shown.slice(0, limit).map((g) => {
              const st = giftStatus(g, today)
              return (
                <li key={g.id}>
                  <button type="button" className="gc" data-gift={st} onClick={() => setOpenId(g.id)}>
                    <span className="gc__top">
                      <span className="gc__code num">{g.code}</span>
                      <span className="gc__balance num">{clp(g.balance)}</span>
                    </span>
                    <span className="gc__who">{g.recipient_name ? `${g.buyer_name} para ${g.recipient_name}` : g.buyer_name}</span>
                    <span className="gc__foot">
                      <span className="chip" data-gift={st}>{GIFT_STATUS[st]}</span>
                      {g.balance < g.amount && st !== 'anulada' && <span className="num">de {clp(g.amount)}</span>}
                      {st !== 'anulada' && <span>{st === 'vencida' ? 'Venció' : 'Vence'} el {dateWithYear(g.expires_on)}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      {shown.length > limit && <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + 10)}>Mostrar más giftcards</button>}

      {open && <GiftcardSheet card={open} names={names} sede={open.sede_id ? sedes[open.sede_id] : undefined} onClose={() => setOpenId(null)} />}
      {selling && <GiftcardDialog open onClose={() => setSelling(false)} />}
    </section>
  )
}

function GiftcardSheet({ card: g, names, sede, onClose }: { card: GiftCard; names: Names; sede?: string; onClose: () => void }) {
  const { can } = useAuth()
  const manage = can('giftcards.manage')
  const st = giftStatus(g)
  const [moves, setMoves] = useState<GiftMove[]>([])
  const [limit, setLimit] = useState(3)
  const [reason, setReason] = useState('')
  const [until, setUntil] = useState(addDays(g.expires_on < todayISO() ? todayISO() : g.expires_on, 90))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const name = (id: string | null) => (id && names[id]) || 'alguien del equipo'
  const to = g.recipient_email || g.buyer_email

  useEffect(() => {
    let alive = true
    supabase.from('gift_card_movements').select('id, kind, amount, appointment_id, note, created_by, created_at').eq('gift_card_id', g.id)
      .order('created_at', { ascending: false }).limit(limit + 1)
      .then(({ data }) => { if (alive) setMoves((data ?? []) as GiftMove[]) })
    return () => { alive = false }
  }, [g.id, limit, g.balance, g.expires_on, g.voided_at])

  async function rpc(fn: 'void_gift_card' | 'extend_gift_card', args: Record<string, unknown>) {
    if (!reason.trim()) { setError('Escribe el motivo'); return }
    setBusy(true)
    setError('')
    setNotice('')
    const { error: err } = await supabase.rpc(fn, { p_card: g.id, ...args, p_reason: reason.trim() })
    setBusy(false)
    if (err) { setError(err.code === '42501' ? 'No tienes permiso para esto' : err.message || 'No se pudo guardar.'); return }
    setNotice(fn === 'void_gift_card' ? 'Giftcard anulada; su ingreso se anuló en Contabilidad.' : `Ahora vence el ${dateWithYear(String(args.p_expires))}.`)
    notifyChanged('giftcards')
    if (fn === 'void_gift_card') notifyChanged('accounting')
  }

  async function resend() {
    setBusy(true)
    setError('')
    setNotice('')
    const { data, error: err } = await supabase.functions.invoke('gift-card-email', { body: { gift_card_id: g.id, resend: true } })
    setBusy(false)
    if (err || (data as { sent?: boolean } | null)?.sent === false) { setError('No se pudo reenviar el correo.'); return }
    setNotice(`Correo reenviado a ${to}.`)
    notifyChanged('giftcards')
  }

  return (
    <Modal open title={g.code} onClose={onClose} wide>
      {error && <p className="alert" role="alert">{error}</p>}
      {notice && <p className="small gc-ok" role="status">{notice}</p>}
      <GiftcardTicket card={g} compact />
      <dl className="facts">
        <div><dt>Estado</dt><dd><span className="chip" data-gift={st}>{GIFT_STATUS[st]}</span></dd></div>
        <div><dt>Saldo</dt><dd className="num strong">{clp(g.balance)} de {clp(g.amount)}</dd></div>
        <div><dt>{st === 'vencida' ? 'Venció' : 'Vence'}</dt><dd>{dateWithYear(g.expires_on)}</dd></div>
        <div><dt>Compró</dt><dd className="gc-contact">
          <span>{g.buyer_name}</span>
          {g.buyer_phone && <a className="num" href={`tel:${g.buyer_phone.replace(/\s/g, '')}`}>{g.buyer_phone}</a>}
          {g.buyer_email && <a href={`mailto:${g.buyer_email}`}>{g.buyer_email}</a>}
        </dd></div>
        {(g.recipient_name || g.recipient_email) && <div><dt>Para</dt><dd className="gc-contact">
          {g.recipient_name && <span>{g.recipient_name}</span>}
          {g.recipient_email && <a href={`mailto:${g.recipient_email}`}>{g.recipient_email}</a>}
        </dd></div>}
        {g.message && <div><dt>Mensaje</dt><dd className="pre">“{g.message}”</dd></div>}
        <div><dt>Vendida</dt><dd>{longDate(g.sold_on)} · {PAYMENT_LABEL[g.payment_method]}{sede && ` · ${sede}`}<br /><span className="small muted">por {name(g.created_by)}</span></dd></div>
        <div><dt>Correo</dt><dd>{g.email_sent_at ? <>Enviado a {to} el {day(g.email_sent_at).toLowerCase()}</> : to ? 'No enviado' : 'Sin correo registrado'}</dd></div>
        {g.voided_at && <div><dt>Anulada</dt><dd>{day(g.voided_at)}, por {name(g.voided_by)}{g.void_reason && <><br /><span className="small muted">{g.void_reason}</span></>}</dd></div>}
      </dl>

      {st !== 'anulada' && (
        <div className="actions-wrap">
          <GiftcardShare card={g} phone={g.recipient_name ? null : g.buyer_phone} />
          {manage && to && <button type="button" className="btn btn-ghost" disabled={busy} onClick={resend}><Mail size={18} strokeWidth={1.75} aria-hidden />Reenviar correo</button>}
        </div>
      )}

      {manage && st !== 'anulada' && (
        <section className="decide" aria-label="Acciones del CEO">
          <div className="field">
            <label htmlFor={`gc-reason-${g.id}`}>Motivo</label>
            <textarea id={`gc-reason-${g.id}`} className="input" rows={2} maxLength={250} placeholder="Por qué se extiende o se anula" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="gc-extend">
            <div className="field">
              <label htmlFor={`gc-until-${g.id}`}>Nuevo vencimiento</label>
              <input id={`gc-until-${g.id}`} type="date" className="input num" min={addDays(g.expires_on < todayISO() ? todayISO() : g.expires_on, 1)} value={until} onChange={(e) => setUntil(e.target.value)} />
            </div>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => rpc('extend_gift_card', { p_expires: until })}>Extender vencimiento</button>
          </div>
          {g.balance === g.amount
            ? <button type="button" className="btn btn-ghost btn-danger" disabled={busy} onClick={() => rpc('void_gift_card', {})}>Anular giftcard</button>
            : <p className="small muted">Ya tiene canjes: no se puede anular.</p>}
        </section>
      )}

      <section className="followup" aria-label="Historial">
        <h3 className="followup__title">Historial</h3>
        {moves.length === 0 ? <p className="muted">Sin movimientos todavía.</p> : (
          <ul className="followup__list">
            {moves.slice(0, limit).map((m) => (
              <li key={m.id}>
                <p className="gc-move"><span>{MOVE_LABEL[m.kind]}</span>{m.amount > 0 && <span className="num">{m.kind === 'canje' ? '−' : m.kind === 'devolucion_saldo' ? '+' : ''}{clp(m.amount)}</span>}</p>
                {m.note && <p className="small pre">{m.note}</p>}
                <span className="small muted">{name(m.created_by)} · {day(m.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
        {moves.length > limit && <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + 10)}>Mostrar más</button>}
      </section>
      <GiftcardPrint card={g} />
    </Modal>
  )
}
