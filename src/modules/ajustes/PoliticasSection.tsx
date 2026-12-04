import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { Toggle } from '../../ui/Toggle'

/** Bloques separados por línea en blanco; la primera línea de un bloque con varias es su título (igual que el correo). */
const blocks = (t: string) => t.replace(/\r\n/g, '\n').split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((l) => l.length)
  .map((l) => (l.length > 1 ? { title: l[0], body: l.slice(1).join('\n') } : { title: null, body: l[0] }))

/** C4: políticas que van en el correo de confirmación. Todo el equipo las lee; solo el CEO las edita. */
export function PoliticasSection() {
  const { role } = useAuth()
  const edit = role === 'ceo'
  const [text, setText] = useState<string | null>(null)
  const [enabled, setEnabled] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    let alive = true
    supabase.from('clinic_settings').select('booking_policies, booking_email_enabled').eq('id', 1).maybeSingle()
      .then(({ data }) => {
        if (!alive) return
        const d = data as { booking_policies: string | null; booking_email_enabled: boolean } | null
        setText(d?.booking_policies ?? '')
        setEnabled(d?.booking_email_enabled ?? true)
      })
    return () => { alive = false }
  }, [])

  async function save() {
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.from('clinic_settings')
      .update({ booking_policies: text?.trim() || null, booking_email_enabled: enabled }).eq('id', 1)
    setBusy(false)
    setMsg(error ? { ok: false, text: error.code === '42501' ? 'No tienes permiso para esto' : 'No se pudo guardar.' } : { ok: true, text: 'Políticas guardadas.' })
  }

  if (text === null) return <p className="muted">Cargando…</p>

  if (!edit) {
    return text ? (
      <div className="policies">
        {blocks(text).map((b, i) => (
          <div key={i}>{b.title && <h4>{b.title}</h4>}<p>{b.body}</p></div>
        ))}
        <p className="small muted">Van en el correo de confirmación que recibe el cliente al agendar. Solo el CEO las cambia.</p>
      </div>
    ) : <p className="muted">Todavía no hay políticas escritas.</p>
  }

  return (
    <div className="form-grid">
      {msg && <p className={msg.ok ? 'small muted' : 'alert'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      <Toggle label="Enviar confirmación por correo al agendar" hint="Con los datos de la cita y estas políticas" checked={enabled} onChange={setEnabled} />
      <div className="field">
        <label htmlFor="pol-text">Texto de las políticas</label>
        <textarea id="pol-text" className="input" rows={12} maxLength={8000} value={text} onChange={(e) => setText(e.target.value)} />
        <small className="muted">Separa cada tema con una línea en blanco; la primera línea de cada tema se muestra como título.</small>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'Guardando…' : 'Guardar políticas'}</button>
    </div>
  )
}
