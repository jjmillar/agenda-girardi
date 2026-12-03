import { MapPin, Plus, Stethoscope } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { notifyChanged, onChanged } from '../../lib/events'
import { Modal } from '../../ui/Modal'
import { Toggle } from '../../ui/Toggle'

interface Sede { id: string; name: string; address: string | null; phone: string | null; active: boolean }
interface Pro { id: string; full_name: string; specialty: string | null; phone: string | null; email: string | null; active: boolean; professional_sedes: { sede_id: string }[] }

export function SedesSection() {
  const [sedes, setSedes] = useState<Sede[]>([])
  const [pros, setPros] = useState<Pro[]>([])
  const [sede, setSede] = useState<Sede | 'new' | null>(null)
  const [pro, setPro] = useState<Pro | 'new' | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => onChanged('catalog', () => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('sedes').select('id, name, address, phone, active').order('name'),
      supabase.from('professionals').select('id, full_name, specialty, phone, email, active, professional_sedes(sede_id)').order('full_name'),
    ]).then(([s, p]) => { if (alive) { setSedes((s.data ?? []) as Sede[]); setPros((p.data ?? []) as Pro[]) } })
    return () => { alive = false }
  }, [version])

  const sedeName = (id: string) => sedes.find((s) => s.id === id)?.name
  return (
    <>
      <h3 className="section-title">Sedes</h3>
      <ul className="mini-list">
        {sedes.map((s) => (
          <li key={s.id} data-inactive={!s.active || undefined}>
            <button type="button" className="btn-text row-link" onClick={() => setSede(s)}><MapPin size={18} strokeWidth={1.75} aria-hidden />{s.name}</button>
            <span className="small muted">{s.active ? s.address ?? '' : 'Inactiva'}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-ghost" onClick={() => setSede('new')}><Plus size={20} strokeWidth={1.75} aria-hidden />Agregar sede</button>

      <h3 className="section-title">Profesionales</h3>
      {pros.length === 0 ? <p className="muted">Agrega a quienes atienden para poder agendarles citas.</p> : (
        <ul className="mini-list">
          {pros.map((p) => (
            <li key={p.id} data-inactive={!p.active || undefined}>
              <button type="button" className="btn-text row-link" onClick={() => setPro(p)}><Stethoscope size={18} strokeWidth={1.75} aria-hidden />{p.full_name}</button>
              <span className="small muted">{p.active ? (p.professional_sedes.map((x) => sedeName(x.sede_id)).filter(Boolean).join(', ') || 'Todas las sedes') : 'Inactiva'}</span>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-ghost" onClick={() => setPro('new')}><Plus size={20} strokeWidth={1.75} aria-hidden />Agregar profesional</button>

      {sede && <SedeDialog open sede={sede === 'new' ? undefined : sede} onClose={() => setSede(null)} />}
      {pro && <ProfesionalDialog open pro={pro === 'new' ? undefined : pro} onClose={() => setPro(null)} />}
    </>
  )
}

const errMsg = (code?: string) => (code === '23505' ? 'Ya existe una con ese nombre' : code === '42501' ? 'No tienes permiso para esto' : 'No se pudo guardar.')

export function SedeDialog({ open, onClose, sede }: { open: boolean; onClose: () => void; sede?: Sede }) {
  const [name, setName] = useState(sede?.name ?? '')
  const [address, setAddress] = useState(sede?.address ?? '')
  const [phone, setPhone] = useState(sede?.phone ?? '')
  const [active, setActive] = useState(sede?.active ?? true)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setError('Escribe el nombre de la sede'); return }
    const payload = { name: name.trim(), address: address.trim() || null, phone: phone.trim() || null, active }
    const { error: err } = sede ? await supabase.from('sedes').update(payload).eq('id', sede.id) : await supabase.from('sedes').insert(payload)
    if (err) { setError(errMsg(err.code)); return }
    notifyChanged('catalog')
    onClose()
  }
  return (
    <Modal open={open} title={sede ? 'Editar sede' : 'Nueva sede'} onClose={onClose}
      footer={<button type="submit" form="sede-form" className="btn btn-primary btn-block">Guardar sede</button>}>
      <form id="sede-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="field"><label htmlFor="sede-name">Nombre</label><input id="sede-name" className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="sede-addr">Dirección</label><input id="sede-addr" className="input" maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} /></div>
        <div className="field"><label htmlFor="sede-phone">Teléfono</label><input id="sede-phone" className="input num" inputMode="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        {sede && <Toggle label="Activa" hint="Las inactivas no aparecen al agendar ni en el stock" checked={active} onChange={setActive} />}
      </form>
    </Modal>
  )
}

export function ProfesionalDialog({ open, onClose, pro }: { open: boolean; onClose: () => void; pro?: Pro }) {
  const [sedes, setSedes] = useState<Sede[]>([])
  const [name, setName] = useState(pro?.full_name ?? '')
  const [specialty, setSpecialty] = useState(pro?.specialty ?? '')
  const [phone, setPhone] = useState(pro?.phone ?? '')
  const [email, setEmail] = useState(pro?.email ?? '')
  const [active, setActive] = useState(pro?.active ?? true)
  const [at, setAt] = useState<string[]>(pro?.professional_sedes.map((x) => x.sede_id) ?? [])
  const [error, setError] = useState('')
  useEffect(() => { supabase.from('sedes').select('id, name, address, phone, active').eq('active', true).order('name').then(({ data }) => setSedes((data ?? []) as Sede[])) }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setError('Escribe el nombre'); return }
    const payload = { full_name: name.trim(), specialty: specialty.trim() || null, phone: phone.trim() || null, email: email.trim() || null, active }
    const res = pro ? await supabase.from('professionals').update(payload).eq('id', pro.id).select('id').single()
      : await supabase.from('professionals').insert(payload).select('id').single()
    if (res.error) { setError(errMsg(res.error.code)); return }
    const id = (res.data as { id: string }).id
    const before = pro?.professional_sedes.map((x) => x.sede_id) ?? []
    const add = at.filter((s) => !before.includes(s))
    const del = before.filter((s) => !at.includes(s))
    if (add.length) await supabase.from('professional_sedes').upsert(add.map((s) => ({ professional_id: id, sede_id: s })), { onConflict: 'professional_id,sede_id' })
    if (del.length) await supabase.from('professional_sedes').delete().eq('professional_id', id).in('sede_id', del)
    notifyChanged('catalog')
    onClose()
  }
  return (
    <Modal open={open} title={pro ? 'Editar profesional' : 'Nuevo profesional'} onClose={onClose}
      footer={<button type="submit" form="pro-form" className="btn btn-primary btn-block">Guardar profesional</button>}>
      <form id="pro-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="field"><label htmlFor="pro-name">Nombre</label><input id="pro-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Dra. …" /></div>
        <div className="field"><label htmlFor="pro-spec">Especialidad</label><input id="pro-spec" className="input" maxLength={80} value={specialty} onChange={(e) => setSpecialty(e.target.value)} /></div>
        <div className="form-row">
          <div className="field"><label htmlFor="pro-phone">Teléfono</label><input id="pro-phone" className="input num" inputMode="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="field"><label htmlFor="pro-email">Correo</label><input id="pro-email" type="email" className="input" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        </div>
        <h3 className="section-title">Atiende en</h3>
        {sedes.map((s) => <Toggle key={s.id} label={s.name} checked={at.includes(s.id)} onChange={(v) => setAt(v ? [...at, s.id] : at.filter((x) => x !== s.id))} />)}
        <small className="muted">Sin sedes marcadas, puede atender en todas.</small>
        {pro && <Toggle label="Activo" hint="Los inactivos no se ofrecen al agendar" checked={active} onChange={setActive} />}
      </form>
    </Modal>
  )
}
