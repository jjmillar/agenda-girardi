import { Printer } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../../lib/supabase'
import { notifyChanged } from '../../lib/events'
import { clp } from '../../lib/dates'
import { parseCLP } from '../../lib/numbers'
import { PAYMENT_LABEL, PAYMENT_METHODS, type PaymentMethod } from '../../lib/payments'
import { Modal } from '../../ui/Modal'
import { Toggle } from '../../ui/Toggle'
import { dateWithYear, MAX_AMOUNT, MIN_AMOUNT, whatsappHref, type GiftCard } from './giftcardData'
import './servicios.css'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const clean = (s: string) => s.replace(/[%,()]/g, ' ').trim()
interface ClientHit { id: string; first_names: string; last_name_p: string | null; last_name_m: string | null; phone: string | null; email: string | null }
const fullName = (c: ClientHit) => [c.first_names, c.last_name_p, c.last_name_m].filter(Boolean).join(' ')
type Ticket = Pick<GiftCard, 'code' | 'amount' | 'balance' | 'expires_on' | 'buyer_name' | 'recipient_name' | 'message'>

/** La giftcard como se entrega: monto, código y vencimiento a la vista. */
export function GiftcardTicket({ card, compact }: { card: Ticket; compact?: boolean }) {
  return (
    <div className="gc-ticket" data-compact={compact || undefined}>
      <span className="gc-ticket__brand">Girardi Clínica · Giftcard</span>
      <span className="gc-ticket__amount num">{clp(card.balance)}</span>
      {card.balance < card.amount && <span className="gc-ticket__of num">Saldo de {clp(card.amount)}</span>}
      <span className="gc-ticket__code num">{card.code}</span>
      <span className="gc-ticket__until">Válida hasta el {dateWithYear(card.expires_on)}</span>
    </div>
  )
}

/** S6: versión para imprimir. Solo aparece al imprimir; el resto de la app se oculta. */
export function GiftcardPrint({ card }: { card: Ticket }) {
  return createPortal(
    <div className="gc-print">
      <GiftcardTicket card={card} />
      {card.recipient_name && <p className="gc-print__line">Para <strong>{card.recipient_name}</strong>, de parte de {card.buyer_name}</p>}
      {card.message && <p className="gc-print__msg">“{card.message}”</p>}
      <p className="gc-print__line">Agenda tu hora con Girardi Clínica y presenta este código al pagar: se descuenta en una o varias citas, en cualquier servicio, hasta agotar el saldo.</p>
      <p className="gc-print__small">esteticagirardi.com</p>
    </div>,
    document.body,
  )
}

export function GiftcardShare({ card, phone }: { card: Ticket; phone?: string | null }) {
  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => window.print()}><Printer size={18} strokeWidth={1.75} aria-hidden />Imprimir</button>
      <a className="btn btn-ghost" href={whatsappHref(card, phone)} target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a>
    </>
  )
}

/** S3: cualquiera del equipo vende una giftcard; la base genera el código y registra el ingreso. */
export function GiftcardDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const listId = useId()
  const [amount, setAmount] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [query, setQuery] = useState('')
  const [client, setClient] = useState<ClientHit | null>(null)
  const [hits, setHits] = useState<ClientHit[]>([])
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [gift, setGift] = useState(false)
  const [toName, setToName] = useState('')
  const [toEmail, setToEmail] = useState('')
  const [message, setMessage] = useState('')
  const [sede, setSede] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('efectivo')
  const [sendMail, setSendMail] = useState(true)
  const [services, setServices] = useState<{ id: string; name: string; price: number }[]>([])
  const [sedes, setSedes] = useState<{ id: string; name: string }[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sold, setSold] = useState<GiftCard | null>(null)
  const [mail, setMail] = useState<'' | 'sending' | 'sent' | 'failed'>('')

  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('services').select('id, name, price').eq('active', true).order('name'),
      supabase.from('sedes').select('id, name').eq('active', true).order('name'),
    ]).then(([s, d]) => {
      if (!alive) return
      setServices(((s.data ?? []) as { id: string; name: string; price: number; active?: boolean }[]).filter((x) => x.active !== false))
      setSedes((d.data ?? []) as { id: string; name: string }[])
    })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    const q = clean(query)
    if (client || q.length < 2) return
    const t = setTimeout(async () => {
      const { data } = await supabase.from('clients').select('id, first_names, last_name_p, last_name_m, phone, email')
        .or(`first_names.ilike.%${q}%,last_name_p.ilike.%${q}%,phone.ilike.%${q}%`).eq('active', true).order('first_names').limit(6)
      setHits((data ?? []) as ClientHit[])
    }, 200)
    return () => clearTimeout(t)
  }, [query, client])
  const shownHits = !client && clean(query).length >= 2 ? hits : []

  const to = (gift && toEmail.trim()) || email.trim()
  const canMail = EMAIL.test(to)

  function pickClient(c: ClientHit) {
    setClient(c)
    if (!phone && c.phone) setPhone(c.phone)
    if (!email && c.email) setEmail(c.email)
  }

  function pickService(id: string) {
    setServiceId(id)
    const s = services.find((x) => x.id === id)
    if (s) setAmount(clp(s.price))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const n = parseCLP(amount)
    const name = client ? fullName(client) : query.trim()
    if (!Number.isFinite(n) || n < MIN_AMOUNT || n > MAX_AMOUNT) { setError(`El monto debe estar entre ${clp(MIN_AMOUNT)} y ${clp(MAX_AMOUNT)}`); return }
    if (!name) { setError('Escribe quién compra la giftcard'); return }
    if (email.trim() && !EMAIL.test(email.trim())) { setError('El correo de quien compra no parece válido'); return }
    if (gift && toEmail.trim() && !EMAIL.test(toEmail.trim())) { setError('El correo de quien la recibe no parece válido'); return }
    const send = canMail && sendMail
    setBusy(true)
    setError('')
    const { data, error: err } = await supabase.rpc('sell_gift_card', {
      p_amount: n, p_buyer_client: client?.id ?? null, p_buyer_name: name, p_buyer_phone: phone.trim() || null, p_buyer_email: email.trim() || null,
      p_recipient_name: gift ? toName.trim() || null : null, p_recipient_email: gift ? toEmail.trim() || null : null,
      p_message: gift ? message.trim() || null : null, p_sede: sede || null, p_method: method, p_send_email: send,
    })
    setBusy(false)
    if (err || !data) { setError(err?.code === '42501' ? 'No tienes permiso para esto' : err?.message || 'No se pudo vender la giftcard.'); return }
    const card = (Array.isArray(data) ? data[0] : data) as GiftCard
    setSold(card)
    notifyChanged('giftcards')
    notifyChanged('accounting')
    if (send) {
      setMail('sending')
      const { data: r, error: mErr } = await supabase.functions.invoke('gift-card-email', { body: { gift_card_id: card.id } })
      setMail(mErr || (r as { sent?: boolean } | null)?.sent === false ? 'failed' : 'sent')
    }
  }

  if (sold) {
    return (
      <Modal open={open} title="Giftcard vendida" onClose={onClose}
        footer={<button type="button" className="btn btn-primary btn-block" onClick={onClose}>Listo</button>}>
        <GiftcardTicket card={sold} />
        {mail === 'sending' && <p className="small muted" role="status">Enviando el correo a {to}…</p>}
        {mail === 'sent' && <p className="small gc-ok" role="status">Correo enviado a {to}.</p>}
        {mail === 'failed' && <p className="alert" role="alert">No se pudo enviar el correo. Entrégala impresa o por WhatsApp; el CEO puede reenviarla desde el detalle.</p>}
        <p className="small muted">El ingreso quedó en Contabilidad como Giftcards. Entrégala también impresa o por WhatsApp:</p>
        <div className="actions-wrap"><GiftcardShare card={sold} phone={gift ? null : sold.buyer_phone} /></div>
        <GiftcardPrint card={sold} />
      </Modal>
    )
  }

  return (
    <Modal open={open} title="Vender giftcard" onClose={onClose}
      footer={<button type="submit" form="gc-form" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Vendiendo…' : 'Vender'}</button>}>
      <form id="gc-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="form-row">
          <div className="field">
            <label htmlFor="gc-amount">Monto</label>
            <input id="gc-amount" className="input num" inputMode="numeric" placeholder="$0" value={amount}
              onChange={(e) => { setAmount(e.target.value); setServiceId('') }} onBlur={() => { const n = parseCLP(amount); if (amount.trim() && Number.isFinite(n)) setAmount(clp(n)) }} />
          </div>
          <div className="field">
            <label htmlFor="gc-service">Usar el precio de un servicio</label>
            <select id="gc-service" className="input" value={serviceId} onChange={(e) => pickService(e.target.value)}>
              <option value="">Monto libre</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name} · {clp(s.price)}</option>)}
            </select>
          </div>
        </div>
        <p className="small muted gc-hint">Vale 12 meses y se usa en cualquier servicio, en una o varias citas.</p>

        <div className="field combo">
          <label htmlFor="gc-buyer">Quién compra</label>
          <input id="gc-buyer" className="input" role="combobox" aria-expanded={shownHits.length > 0} aria-controls={listId}
            aria-autocomplete="list" autoComplete="off" maxLength={120} placeholder="Nombre, o busca un cliente"
            value={client ? fullName(client) : query} onChange={(e) => { setClient(null); setQuery(e.target.value) }} />
          {shownHits.length > 0 && (
            <ul id={listId} role="listbox" className="combo__list" aria-label="Clientes encontrados">
              {shownHits.map((c) => (
                <li key={c.id} role="option" aria-selected={false} className="combo__opt" onClick={() => pickClient(c)}>
                  <span>{fullName(c)}</span>
                  {c.phone && <small className="muted num">{c.phone}</small>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="gc-pair">
          <div className="field">
            <label htmlFor="gc-phone">Teléfono</label>
            <input id="gc-phone" className="input num" type="tel" maxLength={30} placeholder="+56 9…" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="gc-email">Correo de quien compra</label>
            <input id="gc-email" className="input" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>

        <Toggle label="Es un regalo" hint="Para otra persona, con su nombre y un mensaje" checked={gift} onChange={setGift} />
        {gift && (
          <>
            <div className="gc-pair">
              <div className="field">
                <label htmlFor="gc-to">Para</label>
                <input id="gc-to" className="input" maxLength={120} autoComplete="off" value={toName} onChange={(e) => setToName(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="gc-to-email">Correo de quien la recibe</label>
                <input id="gc-to-email" className="input" type="email" maxLength={254} value={toEmail} onChange={(e) => setToEmail(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="gc-msg">Mensaje</label>
              <textarea id="gc-msg" className="input" rows={2} maxLength={300} placeholder="Feliz cumpleaños…" value={message} onChange={(e) => setMessage(e.target.value)} />
              <small className="muted num gc-count">{message.length}/300</small>
            </div>
          </>
        )}

        <div className="form-row">
          <div className="field">
            <label htmlFor="gc-method">Medio de pago</label>
            <select id="gc-method" className="input" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABEL[m]}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="gc-sede">Sede</label>
            <select id="gc-sede" className="input" value={sede} onChange={(e) => setSede(e.target.value)}>
              <option value="">Sin sede</option>
              {sedes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        </div>

        {canMail && <Toggle label="Enviar por correo" hint={`A ${to}, con el código, el vencimiento y las políticas`} checked={sendMail} onChange={setSendMail} />}
      </form>
    </Modal>
  )
}
