import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { notifyChanged } from '../../lib/events'
import { todayISO } from '../../lib/dates'
import { parseCLP } from '../../lib/numbers'
import { PAYMENT_LABEL, PAYMENT_METHODS, type PaymentMethod } from '../../lib/payments'
import { Modal } from '../../ui/Modal'
import { MANUAL_CATEGORIES, type Kind } from './types'

const KINDS: [Kind, string][] = [['egreso', 'Gasto'], ['ingreso', 'Ingreso']]

/** C2: gasto o ingreso manual. Lo que nace de citas y devoluciones no se registra aquí. */
export function MovimientoContableDialog({ open, onClose, sedeId }: { open: boolean; onClose: () => void; sedeId?: string }) {
  const [kind, setKind] = useState<Kind>('egreso')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(MANUAL_CATEGORIES.egreso[0])
  const [date, setDate] = useState(todayISO())
  const [sede, setSede] = useState(sedeId ?? '')
  const [method, setMethod] = useState<PaymentMethod | ''>('transferencia')
  const [note, setNote] = useState('')
  const [sedes, setSedes] = useState<{ id: string; name: string }[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    supabase.from('sedes').select('id, name').eq('active', true).order('name')
      .then(({ data }) => { if (alive) setSedes((data ?? []) as { id: string; name: string }[]) })
    return () => { alive = false }
  }, [])

  function pickKind(k: Kind) {
    setKind(k)
    setCategory(MANUAL_CATEGORIES[k][0])
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const n = parseCLP(amount)
    if (!amount.trim() || !Number.isFinite(n)) { setError('Escribe el monto'); return }
    if (n <= 0) { setError('El monto debe ser mayor que cero'); return }
    if (!date) { setError('Elige la fecha'); return }
    setBusy(true)
    setError('')
    const { error: err } = await supabase.from('accounting_entries').insert({
      kind, amount: n, category, occurred_on: date, sede_id: sede || null, method: method || null, note: note.trim() || null,
    })
    setBusy(false)
    if (err) { setError(err.code === '42501' ? 'No tienes permiso para esto' : 'No se pudo guardar el movimiento.'); return }
    notifyChanged('accounting')
    onClose()
  }

  return (
    <Modal open={open} title="Nuevo movimiento" onClose={onClose}
      footer={<button type="submit" form="books-form" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Guardando…' : 'Guardar movimiento'}</button>}>
      <form id="books-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <fieldset className="segmented">
          <legend className="visually-hidden">Tipo de movimiento</legend>
          {KINDS.map(([k, l]) => (
            <label key={k} className="segmented__opt">
              <input type="radio" name="books-kind" value={k} checked={kind === k} onChange={() => pickKind(k)} />
              <span>{l}</span>
            </label>
          ))}
        </fieldset>
        <div className="form-row">
          <div className="field">
            <label htmlFor="books-amount">Monto</label>
            <input id="books-amount" className="input num" inputMode="numeric" placeholder="$0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="books-date">Fecha</label>
            <input id="books-date" type="date" className="input num" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="books-cat">Categoría</label>
          <select id="books-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {MANUAL_CATEGORIES[kind].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="books-sede">Sede</label>
            <select id="books-sede" className="input" value={sede} onChange={(e) => setSede(e.target.value)}>
              <option value="">General</option>
              {sedes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="books-method">Medio de pago</label>
            <select id="books-method" className="input" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod | '')}>
              <option value="">Sin indicar</option>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABEL[m]}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="books-note">Nota</label>
          <input id="books-note" className="input" maxLength={500} placeholder="Ej.: factura 1234" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>
    </Modal>
  )
}
