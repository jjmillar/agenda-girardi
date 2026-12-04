import { FileUp, MessageCircle, Pencil, Phone, Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent, Fragment } from 'react'
import { supabase } from '../../lib/supabase'
import { clp, longDate, timeHM, toISODate } from '../../lib/dates'
import { notifyChanged, onChanged } from '../../lib/events'
import { Modal } from '../../ui/Modal'
import { Toggle } from '../../ui/Toggle'
import { STATUS_LABEL, type Status } from '../agenda/types'
import { ClienteDialog } from './ClienteDialog'
import { age, fullName, PREVISION, type Client } from './types'
import './clientes.css'

interface Note { id: string; body: string; product: string | null; lot: string | null; corrects_note_id: string | null; created_at: string; author_name: string }
type Rec = Record<string, string | number | boolean | null>
interface Appt { id: string; starts_at: string; status: Status; price: number; service: { name: string } | null; professional: { full_name: string } | null }
interface FileRow { id: string; path: string; kind: string; label: string | null; created_at: string }

const REC_TEXT: [string, string][] = [
  ['allergies', 'Alergias'], ['medications', 'Medicamentos'], ['medical_history', 'Antecedentes médicos'], ['surgeries', 'Cirugías'],
  ['contraindications', 'Contraindicaciones'], ['skin_type', 'Tipo de piel'], ['alcohol', 'Alcohol'],
  ['previous_treatments', 'Tratamientos previos'], ['other_notes', 'Otras observaciones'],
]
const REC_BOOL: [string, string][] = [['smoker', 'Fuma'], ['pregnant', 'Embarazada'], ['lactating', 'Lactancia']]
const KIND: Record<string, string> = { foto: 'Foto', consentimiento: 'Consentimiento', examen: 'Examen', otro: 'Otro' }
const MAX_FILE = 10 * 1024 * 1024
const MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
const fmtDate = (ts: string) => longDate(toISODate(new Date(ts)))

/** S4: ficha completa en el lugar, todo visible en una página (sin pestañas). La parte clínica solo vía RPC con registro de acceso. */
export function FichaSheet({ clientId, onClose }: { clientId: string; onClose: () => void }) {
  const [client, setClient] = useState<Client | null>(null)
  const [record, setRecord] = useState<Rec | null>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [total, setTotal] = useState(0)
  const [appts, setAppts] = useState<Appt[]>([])
  const [apptLimit, setApptLimit] = useState(3)
  const [files, setFiles] = useState<FileRow[]>([])
  const [editing, setEditing] = useState(false)
  const [editClient, setEditClient] = useState(false)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => onChanged('clients', () => setVersion((v) => v + 1)), [])

  useEffect(() => {
    let alive = true
    supabase.from('clients').select('*').eq('id', clientId).single().then(({ data }) => { if (alive && data) setClient(data as Client) })
    supabase.rpc('open_clinical_record', { p_client: clientId, p_notes_limit: 3, p_notes_offset: 0 }).then(({ data, error: err }) => {
      if (!alive) return
      if (err) { setError('No se pudo abrir la ficha clínica.'); return }
      const d = data as { record: Rec | null; notes: Note[]; notes_total: number }
      setRecord(d.record ?? {})
      setNotes(d.notes)
      setTotal(d.notes_total)
    })
    supabase.from('client_files').select('id, path, kind, label, created_at').eq('client_id', clientId).order('created_at', { ascending: false })
      .then(({ data }) => { if (alive) setFiles((data ?? []) as FileRow[]) })
    return () => { alive = false }
  }, [clientId, version])

  useEffect(() => {
    let alive = true
    supabase.from('appointments').select('id, starts_at, status, price, service:services(name), professional:professionals(full_name)')
      .eq('client_id', clientId).order('starts_at', { ascending: false }).limit(apptLimit + 1)
      .then(({ data }) => { if (alive) setAppts((data ?? []) as unknown as Appt[]) })
    return () => { alive = false }
  }, [clientId, apptLimit, version])

  const moreNotes = useCallback(async () => {
    const { data } = await supabase.rpc('open_clinical_record', { p_client: clientId, p_notes_limit: 10, p_notes_offset: notes.length })
    const d = data as { notes: Note[]; notes_total: number } | null
    if (!d) return
    setNotes((cur) => [...cur, ...d.notes.filter((n) => !cur.some((c) => c.id === n.id))])
    setTotal(d.notes_total)
  }, [clientId, notes.length])

  const name = client ? fullName(client) : 'Ficha'
  const years = age(client?.birth_date)
  const wa = (client?.whatsapp || client?.phone || '').replace(/\D/g, '')

  return (
    <Modal open wide title={name} onClose={onClose}>
      {error && <p className="alert" role="alert">{error}</p>}

      <section aria-label="Datos">
        <div className="section-title">
          <span className="muted">
            {(() => {
              const facts = [years !== null && `${years} años`, client?.rut, client?.prevision && PREVISION[client.prevision]].filter(Boolean) as string[]
              return facts.length ? facts.map((f, i) => <Fragment key={f}>{i > 0 && ' '}<span className="nowrap num">{i > 0 && '· '}{f}</span></Fragment>) : 'Sin RUT ni edad registrados'
            })()}
          </span>
          {client && <button type="button" className="btn btn-text" onClick={() => setEditClient(true)}><Pencil size={18} strokeWidth={1.75} aria-hidden />Editar datos</button>}
        </div>
        {client && (client.phone || wa) && (
          <div className="actions-wrap">
            {client.phone && <a className="btn btn-ghost" href={`tel:${client.phone.replace(/\s/g, '')}`}><Phone size={18} strokeWidth={1.75} aria-hidden />Llamar</a>}
            {wa && <a className="btn btn-ghost" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} strokeWidth={1.75} aria-hidden />WhatsApp</a>}
          </div>
        )}
        {client && (
          <dl className="facts">
            {client.email && <div><dt>Correo</dt><dd>{client.email}</dd></div>}
            {client.instagram && <div><dt>Instagram</dt><dd>{client.instagram}</dd></div>}
            {(client.address || client.comuna) && <div><dt>Dirección</dt><dd>{[client.address, client.comuna, client.city].filter(Boolean).join(', ')}</dd></div>}
            {client.emergency_name && <div><dt>Emergencia</dt><dd>{client.emergency_name} {client.emergency_phone && <span className="num">· {client.emergency_phone}</span>}</dd></div>}
            <div><dt>Consentimientos</dt><dd>{[client.consent_data && 'Datos', client.consent_photos && 'Fotos', client.consent_marketing && 'Promociones'].filter(Boolean).join(' · ') || <span className="warn-text">Sin consentimiento de datos</span>}</dd></div>
            {client.notes && <div><dt>Notas</dt><dd>{client.notes}</dd></div>}
          </dl>
        )}
      </section>

      <section aria-label="Ficha clínica">
        <div className="section-title">
          <h3>Ficha clínica</h3>
          {record && !editing && <button type="button" className="btn btn-text" onClick={() => setEditing(true)}><Pencil size={18} strokeWidth={1.75} aria-hidden />Editar ficha</button>}
        </div>
        {record === null ? <p className="muted">Abriendo ficha…</p>
          : editing ? <RecordForm clientId={clientId} record={record} onDone={(r) => { if (r) setRecord(r); setEditing(false) }} />
          : <RecordView record={record} />}
      </section>

      <section aria-label="Evoluciones">
        <h3 className="section-title">Evoluciones</h3>
        <NoteForm clientId={clientId} notes={notes} onAdded={() => setVersion((v) => v + 1)} />
        {notes.length === 0 ? <p className="muted">Sin evoluciones todavía.</p> : (
          <ul className="notes" aria-label="Evoluciones">
            {notes.map((n) => (
              <li key={n.id} className="note">
                <div className="note__head">
                  <span className="small muted">{fmtDate(n.created_at)} · <span className="num">{timeHM(n.created_at)}</span> · {n.author_name}</span>
                  <button type="button" className="btn btn-text btn-sm" data-note={n.id}
                    onClick={() => window.dispatchEvent(new CustomEvent('ag:corregir', { detail: n.id }))}>Corregir</button>
                </div>
                {n.corrects_note_id && <span className="chip">Corrige una evolución anterior</span>}
                <p className="note__body">{n.body}</p>
                {(n.product || n.lot) && <p className="small muted">{[n.product && `Producto: ${n.product}`, n.lot && `Lote: ${n.lot}`].filter(Boolean).join(' · ')}</p>}
              </li>
            ))}
          </ul>
        )}
        {notes.length < total && (
          <button type="button" className="btn btn-ghost" onClick={moreNotes}>Mostrar más ({total - notes.length})</button>
        )}
      </section>

      <section aria-label="Citas">
        <h3 className="section-title">Citas</h3>
        {appts.length === 0 ? <p className="muted">Sin citas registradas.</p> : (
          <ul className="mini-list">
            {appts.slice(0, apptLimit).map((a) => (
              <li key={a.id}>
                <span><span className="num">{fmtDate(a.starts_at)} · {timeHM(a.starts_at)}</span><br />
                  <span className="small muted">{[a.service?.name, a.professional?.full_name].filter(Boolean).join(' · ')} · <span className="num">{clp(a.price)}</span></span></span>
                <span className="chip" data-status={a.status}>{STATUS_LABEL[a.status]}</span>
              </li>
            ))}
          </ul>
        )}
        {appts.length > apptLimit && <button type="button" className="btn btn-ghost" onClick={() => setApptLimit((l) => l + 10)}>Mostrar más</button>}
      </section>

      <section aria-label="Archivos">
        <h3 className="section-title">Fotos y documentos</h3>
        <Files clientId={clientId} files={files} onUploaded={() => setVersion((v) => v + 1)} photosOk={!!client?.consent_photos} />
      </section>

      {editClient && client && <ClienteDialog open client={client} onClose={() => setEditClient(false)} />}
    </Modal>
  )
}

function RecordView({ record }: { record: Rec }) {
  const rows = REC_TEXT.filter(([k]) => record[k])
  const flags = REC_BOOL.filter(([k]) => record[k] === true).map(([, l]) => l)
  if (!rows.length && !flags.length && !record.fitzpatrick) return <p className="muted">Ficha vacía. Completa alergias y antecedentes antes del primer tratamiento.</p>
  return (
    <dl className="facts">
      {record.allergies ? null : <div><dt>Alergias</dt><dd className="muted">Sin registrar</dd></div>}
      {rows.map(([k, l]) => <div key={k}><dt>{l}</dt><dd className={k === 'allergies' || k === 'contraindications' ? 'strong' : undefined}>{String(record[k])}</dd></div>)}
      {record.fitzpatrick ? <div><dt>Fitzpatrick</dt><dd className="num">Tipo {['I', 'II', 'III', 'IV', 'V', 'VI'][Number(record.fitzpatrick) - 1]}</dd></div> : null}
      {flags.length > 0 && <div><dt>Condiciones</dt><dd className="strong">{flags.join(' · ')}</dd></div>}
    </dl>
  )
}

function RecordForm({ clientId, record, onDone }: { clientId: string; record: Rec; onDone: (r?: Rec) => void }) {
  const [r, setR] = useState<Rec>({ ...record })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const data: Rec = {}
    for (const [k] of REC_TEXT) data[k] = String(r[k] ?? '').trim() || null
    for (const [k] of REC_BOOL) data[k] = (r[k] as boolean | null) ?? null
    data.fitzpatrick = r.fitzpatrick ? Number(r.fitzpatrick) : null
    const { error: err } = await supabase.rpc('save_clinical_record', { p_client: clientId, p_data: data })
    setBusy(false)
    if (err) { setError('No se pudo guardar la ficha.'); return }
    onDone(data)
  }
  return (
    <form className="form-grid" onSubmit={save}>
      {error && <p className="alert" role="alert">{error}</p>}
      {REC_TEXT.map(([k, l]) => (
        <div className="field" key={k}>
          <label htmlFor={`rec-${k}`}>{l}</label>
          {k === 'skin_type' || k === 'alcohol'
            ? <input id={`rec-${k}`} className="input" maxLength={k === 'alcohol' ? 200 : 120} value={String(r[k] ?? '')} onChange={(e) => setR({ ...r, [k]: e.target.value })} />
            : <textarea id={`rec-${k}`} className="input" rows={2} maxLength={4000} value={String(r[k] ?? '')} onChange={(e) => setR({ ...r, [k]: e.target.value })} />}
        </div>
      ))}
      <div className="field">
        <label htmlFor="rec-fitz">Fototipo Fitzpatrick</label>
        <select id="rec-fitz" className="input" value={String(r.fitzpatrick ?? '')} onChange={(e) => setR({ ...r, fitzpatrick: e.target.value || null })}>
          <option value="">Sin indicar</option>
          {['I', 'II', 'III', 'IV', 'V', 'VI'].map((t, i) => <option key={t} value={i + 1}>Tipo {t}</option>)}
        </select>
      </div>
      {REC_BOOL.map(([k, l]) => <Toggle key={k} label={l} checked={r[k] === true} onChange={(v) => setR({ ...r, [k]: v })} />)}
      <div className="actions-wrap">
        <button type="button" className="btn btn-ghost" onClick={() => onDone()}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar ficha'}</button>
      </div>
    </form>
  )
}

function NoteForm({ clientId, notes, onAdded }: { clientId: string; notes: Note[]; onAdded: () => void }) {
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [product, setProduct] = useState('')
  const [lot, setLot] = useState('')
  const [corrects, setCorrects] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const h = (e: Event) => { setCorrects((e as CustomEvent<string>).detail); setOpen(true); setTimeout(() => ref.current?.focus(), 0) }
    window.addEventListener('ag:corregir', h)
    return () => window.removeEventListener('ag:corregir', h)
  }, [])

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!body.trim() || busy) return
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('add_clinical_note', {
      p_client: clientId, p_body: body.trim(), p_product: product.trim() || null, p_lot: lot.trim() || null, p_corrects: corrects,
    })
    setBusy(false)
    if (err) { setError('No se pudo agregar la evolución.'); return }
    setBody(''); setProduct(''); setLot(''); setCorrects(null); setOpen(false)
    notifyChanged('clients')
    onAdded()
  }

  if (!open) return <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}><Plus size={20} strokeWidth={1.75} aria-hidden />Nueva evolución</button>
  const target = notes.find((n) => n.id === corrects)
  return (
    <form className="form-grid note-form" onSubmit={add}>
      {error && <p className="alert" role="alert">{error}</p>}
      {corrects && (
        <p className="small correcting">Corrigiendo la evolución del {target ? fmtDate(target.created_at) : 'registro anterior'}. La original se conserva.
          {' '}<button type="button" className="btn-text" onClick={() => setCorrects(null)}>Quitar</button></p>
      )}
      <div className="field">
        <label htmlFor="note-body">Nueva evolución</label>
        <textarea ref={ref} id="note-body" className="input" rows={3} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      <div className="form-row">
        <div className="field"><label htmlFor="note-product">Producto</label><input id="note-product" className="input" maxLength={200} value={product} onChange={(e) => setProduct(e.target.value)} /></div>
        <div className="field"><label htmlFor="note-lot">Lote</label><input id="note-lot" className="input num" maxLength={60} value={lot} onChange={(e) => setLot(e.target.value)} /></div>
      </div>
      <p className="small muted">Las evoluciones no se editan ni se borran: para corregir, agrega una nueva.</p>
      <div className="actions-wrap">
        <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setCorrects(null) }}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={!body.trim() || busy}>{busy ? 'Guardando…' : 'Agregar evolución'}</button>
      </div>
    </form>
  )
}

function Files({ clientId, files, onUploaded, photosOk }: { clientId: string; files: FileRow[]; onUploaded: () => void; photosOk: boolean }) {
  const [kind, setKind] = useState('foto')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function upload(file: File) {
    setError('')
    if (file.size > MAX_FILE) { setError('El archivo pesa más de 10 MB.'); return }
    if (!MIME.includes(file.type)) { setError('Formato no permitido: usa JPG, PNG, WEBP, HEIC o PDF.'); return }
    setBusy(true)
    const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
    const path = `${clientId}/${crypto.randomUUID()}.${ext}`
    const up = await supabase.storage.from('fichas').upload(path, file, { contentType: file.type, upsert: false })
    if (up.error) { setBusy(false); setError('No se pudo subir el archivo.'); return }
    const { error: err } = await supabase.from('client_files').insert({ client_id: clientId, path, kind, label: file.name.slice(0, 120) })
    setBusy(false)
    if (err) { setError('El archivo subió, pero no se pudo registrar.'); return }
    onUploaded()
  }

  async function openFile(path: string) {
    const { data } = await supabase.storage.from('fichas').createSignedUrl(path, 60)
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      {error && <p className="alert" role="alert">{error}</p>}
      {kind === 'foto' && !photosOk && <p className="small warn-text">Esta clienta no ha autorizado fotos clínicas.</p>}
      <div className="upload-row">
        <label className="visually-hidden" htmlFor="file-kind">Tipo de archivo</label>
        <select id="file-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
          {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <label className="btn btn-ghost" aria-disabled={busy}>
          <FileUp size={20} strokeWidth={1.75} aria-hidden />{busy ? 'Subiendo…' : 'Subir'}
          <input type="file" className="visually-hidden" accept={MIME.join(',')} disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f) }} />
        </label>
      </div>
      {files.length === 0 ? <p className="muted">Sin archivos.</p> : (
        <ul className="mini-list">
          {files.map((f) => (
            <li key={f.id}>
              <button type="button" className="btn-text file-link" onClick={() => openFile(f.path)}>{f.label || 'Archivo'}</button>
              <span className="small muted">{KIND[f.kind]} · {fmtDate(f.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
