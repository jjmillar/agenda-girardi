import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { notifyChanged } from '../../lib/events'
import { clp } from '../../lib/dates'
import { parseCLP } from '../../lib/numbers'
import { Modal } from '../../ui/Modal'
import type { Refund } from './types'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** C3: cualquiera del equipo abre un caso de devolución (o corrige uno pendiente). */
export function DevolucionDialog({ open, onClose, refund }: { open: boolean; onClose: () => void; refund?: Refund }) {
  const [name, setName] = useState(refund?.contact_name ?? '')
  const [phone, setPhone] = useState(refund?.contact_phone ?? '')
  const [email, setEmail] = useState(refund?.contact_email ?? '')
  const [sede, setSede] = useState(refund?.sede_id ?? '')
  const [amount, setAmount] = useState(refund ? clp(refund.amount) : '')
  const [reason, setReason] = useState(refund?.reason ?? '')
  const [details, setDetails] = useState(refund?.details ?? '')
  const [sedes, setSedes] = useState<{ id: string; name: string }[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    supabase.from('sedes').select('id, name').eq('active', true).order('name')
      .then(({ data }) => { if (alive) setSedes((data ?? []) as { id: string; name: string }[]) })
    return () => { alive = false }
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const n = parseCLP(amount)
    if (!name.trim()) { setError('Escribe el nombre del contacto'); return }
    if (email.trim() && !EMAIL.test(email.trim())) { setError('El correo no parece válido'); return }
    if (!amount.trim() || !Number.isFinite(n) || n <= 0) { setError('Escribe el monto a devolver'); return }
    if (!reason.trim()) { setError('Escribe por qué solicita la devolución'); return }
    const values = {
      contact_name: name.trim(), contact_phone: phone.trim() || null, contact_email: email.trim() || null,
      sede_id: sede || null, amount: n, reason: reason.trim(), details: details.trim() || null,
    }
    setBusy(true)
    setError('')
    const { error: err } = refund
      ? await supabase.from('refunds').update(values).eq('id', refund.id)
      : await supabase.from('refunds').insert(values)
    setBusy(false)
    if (err) { setError(err.code === '42501' ? 'No tienes permiso para esto' : 'No se pudo guardar el caso.'); return }
    notifyChanged('refunds')
    onClose()
  }

  return (
    <Modal open={open} title={refund ? 'Editar caso' : 'Nueva devolución'} onClose={onClose}
      footer={<button type="submit" form="refund-form" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Guardando…' : refund ? 'Guardar cambios' : 'Crear caso'}</button>}>
      <form id="refund-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="field">
          <label htmlFor="rf-name">Nombre del contacto</label>
          <input id="rf-name" className="input" maxLength={120} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="rf-phone">Teléfono</label>
            <input id="rf-phone" className="input num" type="tel" maxLength={30} placeholder="+56 9…" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rf-email">Correo</label>
            <input id="rf-email" className="input" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="rf-amount">Monto a devolver</label>
            <input id="rf-amount" className="input num" inputMode="numeric" placeholder="$0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rf-sede">Sede</label>
            <select id="rf-sede" className="input" value={sede} onChange={(e) => setSede(e.target.value)}>
              <option value="">Sin sede</option>
              {sedes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="rf-reason">¿Por qué la solicita?</label>
          <textarea id="rf-reason" className="input" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="rf-details">Detalle</label>
          <textarea id="rf-details" className="input" rows={3} maxLength={4000} placeholder="Cita, servicio, lo que se conversó…" value={details} onChange={(e) => setDetails(e.target.value)} />
        </div>
      </form>
    </Modal>
  )
}
