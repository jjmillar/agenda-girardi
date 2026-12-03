import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { notifyChanged } from '../../lib/events'
import { parseQty } from '../../lib/numbers'
import { Modal } from '../../ui/Modal'
import type { Item, Sede } from './types'

type Kind = 'compra' | 'ajuste' | 'traspaso'
const KINDS: [Kind, string][] = [['compra', 'Compra'], ['ajuste', 'Ajuste'], ['traspaso', 'Traspaso']]

/** Compra (+), ajuste (±, p. ej. vencimiento) o traspaso entre sedes (−origen/+destino en una sola escritura). */
export function MovimientoDialog({ open, onClose, item, sedes, sedeId }: { open: boolean; onClose: () => void; item: Item; sedes: Sede[]; sedeId?: string }) {
  const [kind, setKind] = useState<Kind>('compra')
  const [from, setFrom] = useState(sedeId || sedes[0]?.id || '')
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const q = parseQty(amount)
    if (!Number.isFinite(q) || (kind !== 'ajuste' && q <= 0)) { setError(kind === 'ajuste' ? 'Escribe una cantidad' : 'La cantidad debe ser mayor que cero'); return }
    if (kind === 'ajuste' && q === 0) { setError('La cantidad no puede ser cero'); return }
    if (!from) { setError('Elige la sede'); return }
    if (kind === 'traspaso' && (!to || to === from)) { setError('Elige una sede de destino distinta'); return }
    const n = note.trim() || null
    type MovRow = { item_id: string; sede_id: string; delta: number; reason: Kind; note: string | null }
    const rows: MovRow[] = kind === 'traspaso'
      ? [{ item_id: item.id, sede_id: from, delta: -q, reason: kind, note: n }, { item_id: item.id, sede_id: to, delta: q, reason: kind, note: n }]
      : [{ item_id: item.id, sede_id: from, delta: q, reason: kind, note: n }]
    setBusy(true)
    setError('')
    const { error: err } = await supabase.from('inventory_movements').insert(rows)
    setBusy(false)
    if (err) { setError(err.code === '42501' ? 'No tienes permiso para esto' : 'No se pudo registrar el movimiento.'); return }
    notifyChanged('inventory')
    onClose()
  }

  return (
    <Modal open={open} title={`Movimiento · ${item.name}`} onClose={onClose}
      footer={<button type="submit" form="mov-form" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Guardando…' : 'Guardar movimiento'}</button>}>
      <form id="mov-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <fieldset className="segmented">
          <legend className="visually-hidden">Tipo de movimiento</legend>
          {KINDS.map(([k, l]) => (
            <label key={k} className="segmented__opt">
              <input type="radio" name="mov-kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
              <span>{l}</span>
            </label>
          ))}
        </fieldset>
        <div className={kind === 'traspaso' ? 'form-row' : undefined}>
          <div className="field">
            <label htmlFor="mov-from">{kind === 'traspaso' ? 'Desde' : 'Sede'}</label>
            <select id="mov-from" className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
              {sedes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          {kind === 'traspaso' && (
            <div className="field">
              <label htmlFor="mov-to">Hacia</label>
              <select id="mov-to" className="input" value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">Elige</option>
                {sedes.filter((s) => s.id !== from).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor="mov-qty">Cantidad</label>
          <input id="mov-qty" className="input num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`en ${item.unit}`} />
          <small className="muted">{kind === 'ajuste' ? 'Usa un número negativo para restar (pérdida, vencimiento, conteo).' : `Unidad: ${item.unit}`}</small>
        </div>
        <div className="field">
          <label htmlFor="mov-note">Nota <span className="muted">(opcional)</span></label>
          <input id="mov-note" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'compra' ? 'Proveedor, factura…' : ''} />
        </div>
      </form>
    </Modal>
  )
}
