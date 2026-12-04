import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthProvider'
import './auth.css'

function AuthLogo() {
  return <span className="auth__logo"><img src="/logo.svg" alt="Girardi Clínica" width={30} height={36} /></span>
}

function AuthLayout({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <main className="auth">
      <div className="auth__sheet enter">
        <AuthLogo />
        <h1 className="auth__title">{title}</h1>
        {lead && <p className="auth__lead">{lead}</p>}
        {children}
      </div>
      <p className="auth__foot muted">Agenda Girardi · © 2026 Girardi Clínica</p>
    </main>
  )
}

const CODE = /^\d{6}$/

// supabase-js entrega el QR como "data:image/svg+xml;utf-8,<svg…>" sin codificar: un "#" dentro del SVG
// corta la URL y la imagen no carga. Se recodifica completo.
function qrSrc(qr: string) {
  const i = qr.indexOf(',')
  const svg = qr.startsWith('data:') ? qr.slice(i + 1) : qr
  if (svg.startsWith('%3C') || svg.startsWith('PHN2Zy')) return qr
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(''); setInfo('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError('Correo o contraseña incorrectos.')
  }

  async function forgot() {
    setError(''); setInfo('')
    if (!email.includes('@')) { setError('Escribe tu correo y vuelve a tocar "Olvidé mi contraseña".'); return }
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/bienvenida` })
    setInfo('Si el correo tiene cuenta, te llegará un enlace para crear una contraseña nueva.')
  }

  return (
    <main className="auth">
      <div className="auth__sheet enter">
        <AuthLogo />
        <h1 className="auth__title auth__title--brand">Agenda Girardi</h1>
        <p className="auth__lead">Entra con tu cuenta de Girardi Clínica.</p>
        <form className="auth__form" onSubmit={submit} noValidate>
          <label className="field">
            <span>Correo</span>
            <input className="input" type="email" autoComplete="username" inputMode="email" required maxLength={254}
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>Contraseña</span>
            <input className="input" type="password" autoComplete="current-password" required maxLength={128}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className="alert" role="alert">{error}</p>}
          {info && <p className="auth__info" role="status">{info}</p>}
          <button className="btn btn-primary btn-block" disabled={busy || !email || !password}>{busy ? 'Entrando…' : 'Entrar'}</button>
          <button type="button" className="btn btn-text" onClick={forgot}>Olvidé mi contraseña</button>
        </form>
      </div>
      <p className="auth__foot muted">Agenda Girardi · © 2026 Girardi Clínica</p>
    </main>
  )
}

export function Welcome() {
  const { finishWelcome } = useAuth()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const strong = pw.length >= 10 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!strong) { setError('Usa al menos 10 caracteres, con mayúsculas, minúsculas y números.'); return }
    if (pw !== pw2) { setError('Las contraseñas no coinciden.'); return }
    setBusy(true); setError('')
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) { setError('No se pudo guardar la contraseña. Pide un enlace nuevo.'); return }
    await finishWelcome()
  }

  return (
    <AuthLayout title="Crea tu contraseña" lead="Con ella entrarás a Agenda Girardi desde el celular o el computador.">
      <form className="auth__form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Contraseña nueva</span>
          <input className="input" type="password" autoComplete="new-password" maxLength={128} value={pw}
            onChange={(e) => setPw(e.target.value)} aria-describedby="pw-hint" />
        </label>
        <p id="pw-hint" className="auth__hint">Al menos 10 caracteres, con mayúsculas, minúsculas y números.</p>
        <label className="field">
          <span>Repite la contraseña</span>
          <input className="input" type="password" autoComplete="new-password" maxLength={128} value={pw2}
            onChange={(e) => setPw2(e.target.value)} />
        </label>
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy || !pw || !pw2}>
          <KeyRound size={18} strokeWidth={1.75} aria-hidden /> {busy ? 'Guardando…' : 'Guardar contraseña'}
        </button>
      </form>
    </AuthLayout>
  )
}

function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span>Código de 6 dígitos</span>
      <input className="input input--code num" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6}
        value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} />
    </label>
  )
}

export function MfaEnroll() {
  const { refresh, signOut } = useAuth()
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const { data: list } = await supabase.auth.mfa.listFactors()
      for (const f of list?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Agenda Girardi' })
      if (!alive) return
      if (error || !data) setError('No se pudo preparar el código. Recarga la página.')
      else setFactor({ id: data.id, qr: qrSrc(data.totp.qr_code), secret: data.totp.secret })
    })()
    return () => { alive = false }
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!factor || !CODE.test(code)) return
    setBusy(true); setError('')
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
    setBusy(false)
    if (error) { setError('Código incorrecto o vencido. Prueba con el siguiente.'); return }
    await refresh()
  }

  return (
    <AuthLayout title="Activa la verificación en 2 pasos"
      lead="La agenda guarda fichas clínicas: cada ingreso pedirá un código de tu app de autenticación (Google Authenticator, 1Password u otra).">
      <form className="auth__form" onSubmit={submit} noValidate>
        <ol className="auth__steps">
          <li>Abre tu app de autenticación y escanea este código.</li>
          <li>Escribe el código de 6 dígitos que aparece.</li>
        </ol>
        <div className="auth__qr">
          {factor
            ? <img src={factor.qr} alt="Código QR para tu app de autenticación" width={184} height={184} />
            : <div className="auth__qr-skeleton" aria-hidden />}
        </div>
        {factor && (
          <p className="auth__hint">
            ¿No puedes escanear? Ingresa esta clave en la app:
            <code className="auth__secret">{factor.secret}</code>
          </p>
        )}
        <CodeField value={code} onChange={setCode} />
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy || !factor || code.length !== 6}>
          <ShieldCheck size={18} strokeWidth={1.75} aria-hidden /> {busy ? 'Verificando…' : 'Activar'}
        </button>
        <button type="button" className="btn btn-text" onClick={signOut}>Salir</button>
      </form>
    </AuthLayout>
  )
}

export function MfaVerify() {
  const { refresh, signOut } = useAuth()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!CODE.test(code)) return
    setBusy(true); setError('')
    const { data } = await supabase.auth.mfa.listFactors()
    const factor = data?.totp.find((f) => f.status === 'verified')
    const { error } = factor
      ? await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
      : { error: new Error('sin factor') }
    setBusy(false)
    if (error) { setError('Código incorrecto o vencido. Prueba con el siguiente.'); setCode(''); return }
    await refresh()
  }

  return (
    <AuthLayout title="Código de verificación" lead="Abre tu app de autenticación y escribe el código de Agenda Girardi.">
      <form className="auth__form" onSubmit={submit} noValidate>
        <CodeField value={code} onChange={setCode} />
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>{busy ? 'Verificando…' : 'Continuar'}</button>
        <button type="button" className="btn btn-text" onClick={signOut}>Salir</button>
      </form>
    </AuthLayout>
  )
}

export function NoAccess() {
  const { signOut } = useAuth()
  return (
    <AuthLayout title="Sin acceso" lead="Tu cuenta no está activa en Agenda Girardi. Pídele al CEO que te invite o te reactive.">
      <button className="btn btn-ghost btn-block" onClick={signOut}>
        <LogOut size={18} strokeWidth={1.75} aria-hidden /> Cerrar sesión
      </button>
    </AuthLayout>
  )
}

export function Loading() {
  return <main className="auth" aria-busy="true"><span className="visually-hidden">Cargando…</span></main>
}
