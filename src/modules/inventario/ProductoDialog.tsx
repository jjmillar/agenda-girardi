import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { notifyChanged } from '../../lib/events'
import { parseCLP, parseQty } from '../../lib/numbers'
import { Modal } from '../../ui/Modal'
import { Toggle } from '../../ui/Toggle'
import type { Item } from './types'

export function ProductoDialog({ open, onClose, item }: { open: boolean; onClose: () => void; item?: Item }) {
  const [name, setName] = useState(item?.name ?? '')
  const [sku, setSku] = useState(item?.sku ?? '')
  const [unit, setUnit] = useState(item?.unit ?? 'unidad')
  const [cost, setCost] = useState(item ? item.cost.toLocaleString('es-CL') : '')
  const [min, setMin] = useState(item ? String(item.min_stock).replace('.', ',') : '')
  const [active, setActive] = useState(item?.active ?? true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const c = cost.trim() ? parseCLP(cost) : 0
    const m = min.trim() ? parseQty(min) : 0
    if (!name.trim()) { setError('Escribe el nombre del producto'); return }
    if (!unit.trim()) { setError('Escribe la unidad'); return }
    if (!(c >= 0) || !(m >= 0)) { setError('Costo y stock mínimo deben ser números positivos'); return }
    const payload = { name: name.trim(), sku: sku.trim() || null, unit: unit.trim(), cost: c, min_stock: m, active }
    setBusy(true)
    const { error: err } = item
      ? await supabase.from('inventory_items').update(payload).eq('id', item.id).select('id').single()
      : await supabase.from('inventory_items').insert(payload).select('id').single()
    setBusy(false)
    if (err) { setError(err.code === '23505' ? 'Ya existe un producto con ese SKU' : err.code === '42501' ? 'No tienes permiso para esto' : 'No se pudo guardar.'); return }
    notifyChanged('inventory')
    onClose()
  }

  return (
    <Modal open={open} title={item ? 'Editar producto' : 'Nuevo producto'} onClose={onClose}
      footer={<button type="submit" form="prod-form" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Guardando…' : 'Guardar producto'}</button>}>
      <form id="prod-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="field"><label htmlFor="prod-name">Nombre</label><input id="prod-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="form-row">
          <div className="field"><label htmlFor="prod-unit">Unidad</label><input id="prod-unit" className="input" maxLength={20} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="ml, jeringa…" /></div>
          <div className="field"><label htmlFor="prod-sku">SKU <span className="muted">(opcional)</span></label><input id="prod-sku" className="input" maxLength={50} value={sku} onChange={(e) => setSku(e.target.value)} /></div>
        </div>
        <div className="form-row">
          <div className="field"><label htmlFor="prod-cost">Costo por unidad</label><input id="prod-cost" className="input num" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="$" /></div>
          <div className="field"><label htmlFor="prod-min">Stock mínimo</label><input id="prod-min" className="input num" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} /></div>
        </div>
        <small className="muted">Bajo el stock mínimo, el producto se marca como “Stock bajo” en esa sede.</small>
        {item && <Toggle label="Activo" hint="Los inactivos no aparecen para nuevos servicios ni en el stock" checked={active} onChange={setActive} />}
      </form>
    </Modal>
  )
}
