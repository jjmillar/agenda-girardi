import { UserPlus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { ROLE_LABEL, type Role } from '../../auth/permissions'
import { supabase } from '../../lib/supabase'
import { notifyChanged, onChanged } from '../../lib/events'
import { Modal } from '../../ui/Modal'

interface StaffRow { user_id: string; full_name: string; role: Role; active: boolean }

/** S6: solo el CEO. Cambios por RPC auditadas; la base impide quedarse sin CEO activo y tocarse a sí mismo. */
export function UsuariosSection() {
  const { session } = useAuth()
  const me = session?.user.id
  const [rows, setRows] = useState<StaffRow[] | null>(null)
  const [inviting, setInviting] = useState(false)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => onChanged('staff', () => setVersion((v) => v + 1)), [])
  useEffect(() => {
    let alive = true
    supabase.from('staff').select('user_id, full_name, role, active').order('full_name')
      .then(({ data }) => { if (alive) setRows((data ?? []) as StaffRow[]) })
    return () => { alive = false }
  }, [version])

  async function call(fn: 'set_staff_role' | 'set_staff_active', args: Record<string, unknown>) {
    setError('')
    const { error: err } = await supabase.rpc(fn, args)
    if (err) setError(err.message.includes('CEO') ? 'Debe quedar al menos un CEO activo.' : 'No se pudo guardar el cambio.')
    setVersion((v) => v + 1)
  }

  return (
    <>
      {error && <p className="alert" role="alert">{error}</p>}
      {rows === null ? <p className="muted">Cargando…</p> : (
        <ul className="mini-list users">
          {rows.map((u) => {
            const self = u.user_id === me
            return (
              <li key={u.user_id} data-inactive={!u.active || undefined}>
                <span className="users__name">{u.full_name}{self && <span className="chip">Tú</span>}</span>
                <span className="users__ctl">
                  <select className="input input--sm" aria-label={`Rol de ${u.full_name}`} value={u.role} disabled={self}
                    onChange={(e) => void call('set_staff_role', { p_user: u.user_id, p_role: e.target.value })}>
                    {(['ceo', 'admin', 'nicole'] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                  <button type="button" role="switch" aria-checked={u.active} aria-label={`Acceso de ${u.full_name}`} disabled={self}
                    className="toggle__switch" onClick={() => void call('set_staff_active', { p_user: u.user_id, p_active: !u.active })}>
                    <span className="toggle__thumb" />
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <p className="small muted">Admin: todo menos usuarios y Meta. Nicole: agenda, clientes con ficha e inbox; ve servicios e inventario sin editarlos.</p>
      <button type="button" className="btn btn-primary" onClick={() => setInviting(true)}><UserPlus size={20} strokeWidth={1.75} aria-hidden />Invitar usuario</button>
      {inviting && <InviteDialog open onClose={() => setInviting(false)} />}
    </>
  )
}

async function fnError(err: unknown) {
  const ctx = (err as { context?: Response })?.context
  try { const j = await ctx?.json(); if (j?.error) return String(j.error) } catch { /* sin cuerpo */ }
  return 'No se pudo enviar la invitación.'
}

export function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<'admin' | 'nicole'>('admin')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError('Escribe un correo válido'); return }
    if (!name.trim()) { setError('Escribe el nombre'); return }
    setBusy(true)
    setError('')
    const { error: err } = await supabase.functions.invoke('invite-staff', { body: { email: email.trim().toLowerCase(), full_name: name.trim(), role } })
    setBusy(false)
    if (err) { setError(await fnError(err)); return }
    notifyChanged('staff')
    onClose()
  }
  return (
    <Modal open={open} title="Invitar usuario" onClose={onClose}
      footer={<button type="submit" form="inv-form" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Enviando…' : 'Enviar invitación'}</button>}>
      <form id="inv-form" className="form-grid" onSubmit={submit} noValidate>
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="field"><label htmlFor="inv-email">Correo</label><input id="inv-email" type="email" inputMode="email" autoComplete="off" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="inv-name">Nombre</label><input id="inv-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <fieldset className="segmented">
          <legend className="visually-hidden">Permiso</legend>
          {(['admin', 'nicole'] as const).map((r) => (
            <label key={r} className="segmented__opt"><input type="radio" name="inv-role" checked={role === r} onChange={() => setRole(r)} /><span>{ROLE_LABEL[r]}</span></label>
          ))}
        </fieldset>
        <p className="small muted">Le llegará un correo para crear su contraseña y activar la verificación en 2 pasos. Por seguridad, el permiso CEO no se invita: se asigna después.</p>
      </form>
    </Modal>
  )
}
