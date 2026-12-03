import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { notifyChanged } from '../../lib/events'
import { clp } from '../../lib/dates'
import { parseCLP, parseQty, qty } from '../../lib/numbers'
import { Modal } from '../../ui/Modal'
import { Toggle } from '../../ui/Toggle'
import { COLORS, type Service } from './types'
import './servicios.css'

interface ItemOpt { id: string; name: string; unit: string }
interface Line { item_id: string; quantity: string }

/** Servicio con sus insumos por sesión. Sin permiso de catálogo (nicole) se muestra en solo lectura. */
export function ServicioDialog({ open, onClose, service }: { open: boolean; onClose: () => void; service?: Service }) {
  const { can } = useAuth()
  const edit = can('manage.catalog')
  const [items, setItems] = useState<ItemOpt[]>([])
  const [name, setName] = useState(service?.name ?? '')
  const [category, setCategory] = useState(service?.category ?? '')
  const [duration, setDuration] = useState(service ? String(service.duration_min) : '60')
  const [price, setPrice] = useState(service ? service.price.toLocaleString('es-CL') : '')
  const [color, setColor] = useState(service?.color ?? COLORS[0])
  const [description, setDescription] = useState(service?.description ?? '')
  const [active, setActive] = useState(service?.active ?? true)
  const [lines, setLines] = useState<Line[]>(() => (service?.service_items ?? []).map((l) => ({ item_id: l.item_id, quantity: String(l.quantity).replace('.', ',') })))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('inventory_items').select('id, name, unit').eq('active', true).order('name').then(({ data }) => setItems((data ?? []) as ItemOpt[]))
  }, [])
  const itemName = (id: string) => items.find((i) => i.id === id)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const d = Number(duration)
    const p = parseCLP(price)
    if (!name.trim()) { setError('Escribe el nombre del servicio'); return }
    if (!Number.isInteger(d) || d < 5 || d > 600) { setError('La duración va de 5 a 600 minutos'); return }
    if (!(p >= 0)) { setError('Escribe un precio válido'); return }
    const clean = lines.filter((l) => l.item_id)
    if (clean.some((l) => !(parseQty(l.quantity) > 0))) { setError('Cada insumo necesita una cantidad mayor que cero'); return }
    if (new Set(clean.map((l) => l.item_id)).size !== clean.length) { setError('Hay un insumo repetido'); return }
    setBusy(true)
    setError('')
    const payload = { name: name.trim(), category: category.trim() || null, duration_min: d, price: p, color, description: description.trim() || null, active }
    const res = service
      ? await supabase.from('services').update(payload).eq('id', service.id).select('id').single()
      : await supabase.from('services').insert(payload).select('id').single()
    if (res.error) { setBusy(false); setError(res.error.code === '42501' ? 'No tienes permiso para esto' : 'No se pudo guardar el servicio.'); return }
    const id = (res.data as { id: string }).id
    if (clean.length) {
      const up = await supabase.from('service_items').upsert(clean.map((l) => ({ service_id: id, item_id: l.item_id, quantity: parseQty(l.quantity) })), { onConflict: 'service_id,item_id' })
      if (up.error) { setBusy(false); setError('El servicio se guardó, pero no sus insumos. Intenta de nuevo.'); return }
    }
    const removed = (service?.service_items ?? []).map((l) => l.item_id).filter((i) => !clean.some((l) => l.item_id === i))
    if (removed.length) await supabase.from('service_items').delete().eq('service_id', id).in('item_id', removed)
    setBusy(false)
    notifyChanged('catalog')
    onClose()
  }

  if (!edit && service) {
    return (
      <Modal open={open} title={service.name} onClose={onClose}>
        <dl className="facts">
          <div><dt>Duración</dt><dd className="num">{service.duration_min} min</dd></div>
          <div><dt>Precio</dt><dd className="num">{clp(service.price)}</dd></div>
          {service.category && <div><dt>Categoría</dt><dd>{service.category}</dd></div>}
          {service.description && <div><dt>Descripción</dt><dd>{service.description}</dd></div>}
        </dl>
        <section aria-label="Insumos">
          <h3 className="section-title">Insumos por sesión</h3>
          {service.service_items.length === 0 ? <p className="muted">No descuenta insumos.</p> : (
            <ul className="mini-list">
              {service.service_items.map((l) => (
                <li key={l.item_id}><span>{itemName(l.item_id)?.name ?? '…'}</span><span className="num">{qty(l.quantity)} {itemName(l.item_id)?.unit}</span></li>
              ))}
            </ul>
          )}
        </section>
      </Modal>
    )
  }

  return (
    <Modal open={open} title={service ? 'Editar servicio' : 'Nuevo servicio'} onClose={onClose}
      footer={<button type="submit" form="svc-form" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Guardando…' : 'Guardar servicio'}</button>}>
      <form id="svc-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="field"><label htmlFor="svc-name">Nombre</label><input id="svc-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="svc-cat">Categoría <span className="muted">(opcional)</span></label><input id="svc-cat" className="input" maxLength={60} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Faciales, Inyectables…" /></div>
        <div className="form-row">
          <div className="field"><label htmlFor="svc-dur">Duración (min)</label><input id="svc-dur" className="input num" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} /></div>
          <div className="field"><label htmlFor="svc-price">Precio</label><input id="svc-price" className="input num" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$" /></div>
        </div>
        <fieldset className="swatches">
          <legend>Color en la agenda</legend>
          {COLORS.map((c) => (
            <label key={c} className="swatch" style={{ ['--c' as string]: c }}>
              <input type="radio" name="svc-color" value={c} checked={color === c} onChange={() => setColor(c)} aria-label={`Color ${c}`} />
            </label>
          ))}
        </fieldset>
        <div className="field"><label htmlFor="svc-desc">Descripción <span className="muted">(opcional)</span></label><textarea id="svc-desc" className="input" rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} /></div>

        <h3 className="section-title">Insumos por sesión</h3>
        <p className="small muted">Se descuentan del inventario de la sede cuando la cita se marca como completada.</p>
        {lines.map((l, i) => (
          <div key={i} className="line">
            <label className="visually-hidden" htmlFor={`svc-item-${i}`}>Insumo {i + 1}</label>
            <select id={`svc-item-${i}`} className="input" value={l.item_id} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, item_id: e.target.value } : x)))}>
              <option value="">Elige un producto</option>
              {items.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
            </select>
            <label className="visually-hidden" htmlFor={`svc-qty-${i}`}>Cantidad del insumo {i + 1}</label>
            <input id={`svc-qty-${i}`} className="input num line__qty" inputMode="decimal" value={l.quantity} placeholder={itemName(l.item_id)?.unit ?? 'cant.'}
              onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
            <button type="button" className="icon-btn" aria-label={`Quitar insumo ${i + 1}`} onClick={() => setLines(lines.filter((_, j) => j !== i))}>
              <Trash2 size={20} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost" onClick={() => setLines([...lines, { item_id: '', quantity: '1' }])}><Plus size={20} strokeWidth={1.75} aria-hidden />Agregar insumo</button>
        {service && <Toggle label="Activo" hint="Los inactivos no se ofrecen al agendar" checked={active} onChange={setActive} />}
      </form>
    </Modal>
  )
}
