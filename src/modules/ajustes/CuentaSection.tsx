import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { ROLE_LABEL } from '../../auth/permissions'
import { supabase } from '../../lib/supabase'
import { Modal } from '../../ui/Modal'

export function CuentaSection() {
  const { staff, session, signOut } = useAuth()
  const [pwd, setPwd] = useState(false)
  const mfa = (session?.user.factors ?? []).some((f) => f.status === 'verified')
  return (
    <>
      <dl className="facts">
        <div><dt>Nombre</dt><dd>{staff?.full_name}</dd></div>
        <div><dt>Correo</dt><dd>{session?.user.email}</dd></div>
        <div><dt>Permiso</dt><dd>{staff ? ROLE_LABEL[staff.role] : ''}</dd></div>
        {staff?.role === 'ceo' && <div><dt>Verificación en 2 pasos</dt><dd className="ok-text"><ShieldCheck size={18} strokeWidth={1.75} aria-hidden />{mfa ? 'Activa' : 'Pendiente'}</dd></div>}
      </dl>
      <div className="actions-wrap">
        <button type="button" className="btn btn-ghost" onClick={() => setPwd(true)}><KeyRound size={18} strokeWidth={1.75} aria-hidden />Cambiar contraseña</button>
        <button type="button" className="btn btn-ghost btn-danger" onClick={() => void signOut()}><LogOut size={18} strokeWidth={1.75} aria-hidden />Cerrar sesión</button>
      </div>
      {pwd && <PasswordDialog onClose={() => setPwd(false)} />}
    </>
  )
}

const strong = (p: string) => p.length >= 10 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p)

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!strong(a)) { setError('Usa 10 caracteres o más, con mayúsculas, minúsculas y números'); return }
    if (a !== b) { setError('Las contraseñas no coinciden'); return }
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password: a })
    setBusy(false)
    if (err) { setError('No se pudo cambiar. Si pasó mucho tiempo, cierra sesión y vuelve a entrar.'); return }
    setOk(true)
  }
  return (
    <Modal open title="Cambiar contraseña" onClose={onClose}
      footer={ok ? <button type="button" className="btn btn-primary btn-block" onClick={onClose}>Listo</button>
        : <button type="submit" form="pwd-form" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Guardando…' : 'Guardar contraseña'}</button>}>
      {ok ? <p>Tu contraseña quedó actualizada.</p> : (
        <form id="pwd-form" className="form-grid" onSubmit={submit} noValidate>
          {error && <p className="alert" role="alert">{error}</p>}
          <div className="field"><label htmlFor="pwd-a">Nueva contraseña</label><input id="pwd-a" type="password" className="input" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /></div>
          <div className="field"><label htmlFor="pwd-b">Repítela</label><input id="pwd-b" type="password" className="input" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /></div>
          <small className="muted">10 caracteres o más, con mayúsculas, minúsculas y números.</small>
        </form>
      )}
    </Modal>
  )
}
