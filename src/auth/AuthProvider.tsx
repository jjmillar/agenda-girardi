import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { can, type Action, type Role } from './permissions'

export type AuthStatus = 'loading' | 'signed-out' | 'welcome' | 'mfa-enroll' | 'mfa-verify' | 'no-access' | 'ready'

interface Staff { role: Role; full_name: string; active: boolean }

interface AuthState {
  status: AuthStatus
  session: Session | null
  staff: Staff | null
  role: Role | null
  can: (a: Action) => boolean
  refresh: () => Promise<void>
  finishWelcome: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

const onWelcomePath = () => window.location.pathname.startsWith('/bienvenida')

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [staff, setStaff] = useState<Staff | null>(null)

  const evaluate = useCallback(async (s: Session | null) => {
    setSession(s)
    if (!s) { setStaff(null); setStatus('signed-out'); return }
    if (onWelcomePath()) { setStatus('welcome'); return }

    // Rol primero (my_role no exige código). Solo el CEO debe usar la verificación en 2 pasos;
    // la base de datos lo impone igual (mfa_ok), esto solo decide qué pantalla mostrar.
    const { data: role } = await supabase.rpc('my_role')
    if (!role) { setStaff(null); setStatus('no-access'); return }

    const { data: aal } = role === 'ceo' ? await supabase.auth.mfa.getAuthenticatorAssuranceLevel() : { data: null }
    if (role === 'ceo' && aal?.currentLevel !== 'aal2') {
      const { data: factors } = await supabase.auth.mfa.listFactors()
      const verified = (factors?.totp ?? []).filter((f) => f.status === 'verified')
      setStatus(verified.length ? 'mfa-verify' : 'mfa-enroll')
      return
    }

    const { data } = await supabase.from('staff').select('role, full_name, active').eq('user_id', s.user.id).maybeSingle()
    const row = data as Staff | null
    setStaff(row?.active ? row : null)
    setStatus(row?.active ? 'ready' : 'no-access')
  }, [])

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data }) => { if (alive) void evaluate(data.session) })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      // Evaluar fuera del callback: supabase-js no permite llamadas a auth dentro de él.
      setTimeout(() => { if (alive) void evaluate(s) }, 0)
    })
    return () => { alive = false; data.subscription.unsubscribe() }
  }, [evaluate])

  const value = useMemo<AuthState>(() => ({
    status,
    session,
    staff,
    role: staff?.role ?? null,
    can: (a) => can(staff?.role, a),
    refresh: async () => {
      const { data } = await supabase.auth.getSession()
      await evaluate(data.session)
    },
    finishWelcome: async () => {
      window.history.replaceState({}, '', '/')
      const { data } = await supabase.auth.getSession()
      await evaluate(data.session)
    },
    signOut: async () => {
      await supabase.auth.signOut()
      window.history.replaceState({}, '', '/')
    },
  }), [status, session, staff, evaluate])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuera de AuthProvider')
  return ctx
}
