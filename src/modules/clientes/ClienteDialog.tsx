import { Save } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { notifyChanged } from '../../lib/events'
import { rutFormato, rutValido } from '../../lib/rut'
import { Modal } from '../../ui/Modal'
import { Toggle } from '../../ui/Toggle'
import type { Client } from './types'

type Form = Record<string, string>
const TEXT = ['first_names', 'last_name_p', 'last_name_m', 'rut', 'birth_date', 'sex', 'phone', 'whatsapp', 'email', 'instagram',
  'address', 'comuna', 'city', 'occupation', 'prevision', 'prevision_detail', 'emergency_name', 'emergency_phone', 'referral', 'notes'] as const

const toForm = (c?: Partial<Client>): Form => Object.fromEntries(TEXT.map((k) => [k, (c?.[k as keyof Client] as string | null) ?? '']))

/** Crear o editar los datos de un cliente (los datos de salud van en la ficha, no aquí). */
export function ClienteDialog({ open, onClose, client, onSaved }: { open: boolean; onClose: () => void; client?: Client; onSaved?: (id: string) => void }) {
  const [f, setF] = useState<Form>(() => toForm(client))
  const [consent, setConsent] = useState({
    consent_data: client?.consent_data ?? false, consent_photos: client?.consent_photos ?? false, consent_marketing: client?.consent_marketing ?? false,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))

  function validate() {
    const e: Record<string, string> = {}
    if (!f.first_names.trim()) e.first_names = 'Escribe al menos un nombre'
    if (f.rut.trim() && !rutValido(f.rut)) e.rut = 'RUT inválido: revisa el dígito verificador'
    if (f.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) e.email = 'Correo inválido'
    setErrors(e)
    const first = Object.keys(e)[0]
    if (first) setTimeout(() => { const el = document.getElementById(`cli-${first}`); el?.focus(); el?.scrollIntoView({ block: 'center' }) }, 0)
    return Object.keys(e).length === 0
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (saving || !validate()) return
    setSaving(true)
    setError('')
    const payload: Record<string, unknown> = { ...consent }
    for (const k of TEXT) payload[k] = f[k].trim() || null
    if (payload.rut) payload.rut = rutFormato(String(payload.rut))
    const res = client
      ? await supabase.from('clients').update(payload).eq('id', client.id).select('id').single()
      : await supabase.from('clients').insert(payload).select('id').single()
    setSaving(false)
    if (res.error) {
      if (res.error.code === '23505') { setErrors({ rut: 'Ya existe un cliente con ese RUT' }); return }
      setError(res.error.code === '42501' ? 'No tienes permiso para esto' : 'No se pudo guardar. Revisa los datos e intenta de nuevo.')
      return
    }
    notifyChanged('clients')
    onSaved?.((res.data as { id: string }).id)
    onClose()
  }

  const field = (k: string, label: string, props: Record<string, unknown> = {}, hint?: ReactNode) => (
    <div className="field">
      <label htmlFor={`cli-${k}`}>{label}</label>
      <input id={`cli-${k}`} className="input" value={f[k]} onChange={set(k)} aria-invalid={errors[k] ? true : undefined}
        aria-describedby={errors[k] ? `cli-${k}-err` : undefined} {...props} />
      {errors[k] ? <small id={`cli-${k}-err`} className="field-error">{errors[k]}</small> : hint}
    </div>
  )

  return (
    <Modal open={open} title={client ? 'Editar cliente' : 'Nuevo cliente'} onClose={onClose}
      footer={<button type="submit" form="cliente-form" className="btn btn-primary btn-block" disabled={saving}>
        <Save size={20} strokeWidth={1.75} aria-hidden />{saving ? 'Guardando…' : 'Guardar cliente'}</button>}>
      <form id="cliente-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <h3 className="section-title">Identificación</h3>
        {field('first_names', 'Nombres', { autoComplete: 'off', maxLength: 80 })}
        <div className="form-row">
          {field('last_name_p', 'Apellido paterno', { maxLength: 60 })}
          {field('last_name_m', 'Apellido materno', { maxLength: 60 })}
        </div>
        <div className="form-row">
          {field('rut', 'RUT', { inputMode: 'text', placeholder: '12.345.678-5', maxLength: 12, onBlur: () => f.rut && rutValido(f.rut) && setF((x) => ({ ...x, rut: rutFormato(x.rut) })) })}
          {field('birth_date', 'Nacimiento', { type: 'date', className: 'input num' })}
        </div>
        <div className="field">
          <label htmlFor="cli-sex">Sexo</label>
          <select id="cli-sex" className="input" value={f.sex} onChange={set('sex')}>
            <option value="">Sin indicar</option><option value="F">Femenino</option><option value="M">Masculino</option><option value="X">Otro</option>
          </select>
        </div>

        <h3 className="section-title">Contacto</h3>
        <div className="form-row">
          {field('phone', 'Teléfono', { type: 'tel', inputMode: 'tel', placeholder: '+56 9 …', maxLength: 30 })}
          {field('whatsapp', 'WhatsApp', { type: 'tel', inputMode: 'tel', maxLength: 30 })}
        </div>
        {field('email', 'Correo', { type: 'email', inputMode: 'email', maxLength: 254 })}
        {field('instagram', 'Instagram', { placeholder: '@usuario', maxLength: 60 })}
        {field('address', 'Dirección', { maxLength: 200 })}
        <div className="form-row">
          {field('comuna', 'Comuna', { maxLength: 60 })}
          {field('city', 'Ciudad', { maxLength: 60 })}
        </div>
        {field('occupation', 'Ocupación', { maxLength: 80 })}

        <h3 className="section-title">Previsión y emergencia</h3>
        <div className="form-row">
          <div className="field">
            <label htmlFor="cli-prevision">Previsión</label>
            <select id="cli-prevision" className="input" value={f.prevision} onChange={set('prevision')}>
              <option value="">Sin indicar</option><option value="fonasa">Fonasa</option><option value="isapre">Isapre</option>
              <option value="particular">Particular</option><option value="otra">Otra</option>
            </select>
          </div>
          {field('prevision_detail', 'Detalle', { maxLength: 80, placeholder: 'Isapre, tramo…' })}
        </div>
        {field('emergency_name', 'Contacto de emergencia', { maxLength: 120 })}
        {field('emergency_phone', 'Teléfono de emergencia', { type: 'tel', inputMode: 'tel', maxLength: 30 })}
        {field('referral', '¿Cómo nos conoció?', { maxLength: 120 })}

        <h3 className="section-title">Consentimientos</h3>
        <Toggle label="Autoriza el tratamiento de sus datos" hint="Ley 19.628: datos personales y de salud" checked={consent.consent_data}
          onChange={(v) => setConsent((c) => ({ ...c, consent_data: v }))} />
        <Toggle label="Autoriza fotos clínicas" hint="Antes y después, solo para su ficha" checked={consent.consent_photos}
          onChange={(v) => setConsent((c) => ({ ...c, consent_photos: v }))} />
        <Toggle label="Acepta mensajes de promociones" checked={consent.consent_marketing}
          onChange={(v) => setConsent((c) => ({ ...c, consent_marketing: v }))} />

        <div className="field">
          <label htmlFor="cli-notes">Notas <span className="muted">(no clínicas)</span></label>
          <textarea id="cli-notes" className="input" rows={2} maxLength={2000} value={f.notes} onChange={set('notes')} />
        </div>
      </form>
    </Modal>
  )
}
