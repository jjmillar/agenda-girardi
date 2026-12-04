import { CalendarPlus, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { readPersisted } from '../../lib/persist'
import { clp, timeHM, todayISO } from '../../lib/dates'
import { notifyChanged } from '../../lib/events'
import { Modal } from '../../ui/Modal'
import { Toggle } from '../../ui/Toggle'
import { citaError } from './citaError'

interface Service { id: string; name: string; duration_min: number; price: number }
interface Sede { id: string; name: string }
interface Pro { id: string; full_name: string; professional_sedes: { sede_id: string }[] }
interface Overlap { id: string; starts_at: string; ends_at: string; client: { first_names: string; last_name_p: string | null } | null }
interface ClientHit { id: string; first_names: string; last_name_p: string | null; last_name_m: string | null; phone: string | null; rut: string | null; email?: string | null }

const fullName = (c: ClientHit) => [c.first_names, c.last_name_p, c.last_name_m].filter(Boolean).join(' ')
const clean = (s: string) => s.replace(/[%,()]/g, ' ').trim()

export function CitaDialog({ open, onClose, date }: { open: boolean; onClose: () => void; date?: string }) {
  const listId = useId()
  const [catalog, setCatalog] = useState<{ services: Service[]; sedes: Sede[]; pros: Pro[] } | null>(null)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<ClientHit[]>([])
  const [client, setClient] = useState<ClientHit | null>(null)
  const [serviceId, setServiceId] = useState('')
  const [sedeId, setSedeId] = useState(() => readPersisted('agenda.sede', ''))
  const [proId, setProId] = useState('')
  const [day, setDay] = useState(() => date ?? readPersisted('agenda.date', todayISO(), 'session'))
  const [time, setTime] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [sendMail, setSendMail] = useState(true)
  // I3: la base permite cruces; si los hay, se avisa y el segundo clic agenda igual.
  const [overlaps, setOverlaps] = useState<Overlap[] | null>(null)
  const slotKey = `${proId}|${day}|${time}|${serviceId}`
  const [warnedKey, setWarnedKey] = useState('')
  const warned = overlaps !== null && overlaps.length > 0 && warnedKey === slotKey

  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('services').select('id, name, duration_min, price').eq('active', true).order('name'),
      supabase.from('sedes').select('id, name').eq('active', true).order('name'),
      supabase.from('professionals').select('id, full_name, professional_sedes(sede_id)').eq('active', true).order('full_name'),
    ]).then(([s, d, p]) => {
      if (alive) setCatalog({ services: (s.data ?? []) as Service[], sedes: (d.data ?? []) as Sede[], pros: (p.data ?? []) as Pro[] })
    })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    const q = clean(query)
    if (client || q.length < 2) return
    const t = setTimeout(async () => {
      const { data } = await supabase.from('clients')
        .select('id, first_names, last_name_p, last_name_m, phone, rut, email')
        .or(`first_names.ilike.%${q}%,last_name_p.ilike.%${q}%,phone.ilike.%${q}%,rut.ilike.%${q}%`)
        .eq('active', true).order('first_names').limit(8)
      setHits((data ?? []) as ClientHit[])
    }, 200)
    return () => clearTimeout(t)
  }, [query, client])

  const shownHits = !client && clean(query).length >= 2 ? hits : []
  const pros = useMemo(
    () => (catalog?.pros ?? []).filter((p) => !sedeId || p.professional_sedes.length === 0 || p.professional_sedes.some((x) => x.sede_id === sedeId)),
    [catalog, sedeId])
  const service = catalog?.services.find((s) => s.id === serviceId)
  const ready = client && serviceId && sedeId && proId && day && time

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready || saving) return
    setSaving(true)
    setError('')
    const startsAt = new Date(`${day}T${time}`)
    if (!warned) {
      const endsAt = new Date(startsAt.getTime() + (service?.duration_min ?? 0) * 60000)
      const { data: hits } = await supabase.from('appointments')
        .select('id, starts_at, ends_at, client:clients(first_names, last_name_p)')
        .eq('professional_id', proId).lt('starts_at', endsAt.toISOString()).gt('ends_at', startsAt.toISOString())
        .not('status', 'in', '(anulada,no_asistio)').order('starts_at')
      const found = (hits ?? []) as unknown as Overlap[]
      if (found.length > 0) { setOverlaps(found); setWarnedKey(slotKey); setSaving(false); return }
    }
    const { data: created, error: err } = await supabase.from('appointments').insert({
      client_id: client!.id, service_id: serviceId, professional_id: proId, sede_id: sedeId,
      starts_at: startsAt.toISOString(), notes: notes.trim() || null,
    }).select('id').single()
    setSaving(false)
    if (err) { setError(citaError(err)); return }
    // C4: la confirmación se envía en segundo plano; la base decide si corresponde (una vez por cita).
    const id = (created as { id?: string } | null)?.id
    if (id && sendMail && client!.email) void supabase.functions.invoke('booking-email', { body: { appointment_id: id } })
    notifyChanged('appointments')
    onClose()
  }

  return (
    <Modal open={open} title="Nueva cita" onClose={onClose}
      footer={<button type="submit" form="cita-form" className="btn btn-primary btn-block" disabled={!ready || saving}>
        <CalendarPlus size={20} strokeWidth={1.75} aria-hidden />{saving ? 'Agendando…' : warned ? 'Agendar igual' : 'Agendar'}</button>}>
      <form id="cita-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        {warned && (
          <div className="alert alert--warn" role="alert">
            <TriangleAlert size={20} strokeWidth={1.75} aria-hidden />
            <div>
              <p className="strong">{pros.find((p) => p.id === proId)?.full_name ?? 'El profesional'} ya tiene una cita que se cruza</p>
              <ul className="alert__list">
                {overlaps!.map((o) => (
                  <li key={o.id} className="num">
                    {timeHM(o.starts_at)}–{timeHM(o.ends_at)}{o.client ? ` · ${[o.client.first_names, o.client.last_name_p].filter(Boolean).join(' ')}` : ''}
                  </li>
                ))}
              </ul>
              <p>Si igual la atiende, toca «Agendar igual».</p>
            </div>
          </div>
        )}

        <div className="field combo">
          <label htmlFor="cita-cliente">Cliente</label>
          <input id="cita-cliente" className="input" role="combobox" aria-expanded={shownHits.length > 0} aria-controls={listId}
            aria-autocomplete="list" autoComplete="off" placeholder="Nombre, teléfono o RUT"
            value={client ? fullName(client) : query}
            onChange={(e) => { setClient(null); setQuery(e.target.value) }} />
          {shownHits.length > 0 && (
            <ul id={listId} role="listbox" className="combo__list" aria-label="Clientes encontrados">
              {shownHits.map((c) => (
                <li key={c.id} role="option" aria-selected={false} className="combo__opt"
                  onClick={() => setClient(c)}>
                  <span>{fullName(c)}</span>
                  {(c.phone || c.rut) && <small className="muted num">{c.phone ?? c.rut}</small>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {catalog ? (
          <>
            <div className="field">
              <label htmlFor="cita-servicio">Servicio</label>
              <select id="cita-servicio" className="input" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                <option value="">Elige un servicio</option>
                {catalog.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              {service && <small className="muted num">{service.duration_min} min · {clp(service.price)}</small>}
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="cita-sede">Sede</label>
                <select id="cita-sede" className="input" value={sedeId} onChange={(e) => { setSedeId(e.target.value); setProId('') }}>
                  <option value="">Elige una sede</option>
                  {catalog.sedes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="cita-pro">Profesional</label>
                <select id="cita-pro" className="input" value={proId} onChange={(e) => setProId(e.target.value)}>
                  <option value="">Elige</option>
                  {pros.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                </select>
              </div>
            </div>
          </>
        ) : <p className="muted">Cargando servicios…</p>}

        <div className="form-row">
          <div className="field">
            <label htmlFor="cita-dia">Día</label>
            <input id="cita-dia" type="date" className="input num" value={day} onChange={(e) => setDay(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="cita-hora">Hora</label>
            <input id="cita-hora" type="time" step={300} className="input num" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label htmlFor="cita-notas">Notas <span className="muted">(opcional)</span></label>
          <textarea id="cita-notas" className="input" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {client && (client.email
          ? <Toggle label="Enviar confirmación por correo" hint={`A ${client.email}, con las políticas de reserva`} checked={sendMail} onChange={setSendMail} />
          : <p className="small muted">Este cliente no tiene correo registrado: no se enviará confirmación.</p>)}
      </form>
    </Modal>
  )
}
