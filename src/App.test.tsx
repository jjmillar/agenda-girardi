import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Fake = {
  session: { user: { id: string } } | null
  aal: { currentLevel: 'aal1' | 'aal2'; nextLevel: 'aal1' | 'aal2' }
  factors: { id: string; status: 'verified' | 'unverified' }[]
  staff: { role: string; full_name: string; active: boolean } | null
}
const fake: Fake = { session: null, aal: { currentLevel: 'aal1', nextLevel: 'aal1' }, factors: [], staff: null }

vi.mock('./lib/supabase', () => {
  const chain = () => {
    const q = {
      select: () => q,
      eq: () => q,
      order: () => q,
      gte: () => q,
      lt: () => q,
      gt: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: fake.staff, error: null }),
      then: (ok: (v: unknown) => void) => ok({ data: [], error: null }),
    }
    return q
  }
  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: fake.session } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signInWithPassword: vi.fn(),
        signOut: vi.fn(),
        mfa: {
          getAuthenticatorAssuranceLevel: async () => ({ data: fake.aal, error: null }),
          listFactors: async () => ({ data: { totp: fake.factors, all: fake.factors }, error: null }),
          enroll: async () => ({ data: { id: 'f1', totp: { qr_code: 'data:image/svg+xml;utf8,<svg/>', secret: 'ABCDEF' } }, error: null }),
          challengeAndVerify: vi.fn(),
        },
      },
      from: () => chain(),
      rpc: async (name: string) => ({ data: name === 'my_role' && fake.staff?.active ? fake.staff.role : null, error: null }),
      channel: () => ({ on() { return this }, subscribe() { return this } }),
      removeChannel: () => {},
    },
  }
})

const { default: App } = await import('./App')
const { Agenda } = await import('./modules/agenda/Agenda')

beforeEach(() => {
  fake.session = null
  fake.aal = { currentLevel: 'aal1', nextLevel: 'aal1' }
  fake.factors = []
  fake.staff = null
  window.history.pushState({}, '', '/')
})

describe('T8 acceso: login, MFA obligatorio y rol', { timeout: 20000 }, () => {
  it('sin sesión muestra el login y no ofrece registrarse', async () => {
    render(<App><p>Contenido</p></App>)
    expect(await screen.findByRole('heading', { name: 'Agenda Girardi' })).toBeInTheDocument()
    expect(screen.getByLabelText('Correo')).toBeInTheDocument()
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.queryByText(/regist/i)).not.toBeInTheDocument()
  })

  it('T18: nicole y admin entran solo con contraseña (aal1, sin factor)', async () => {
    fake.session = { user: { id: 'u1' } }
    fake.staff = { role: 'owner', full_name: 'Nicole QA', active: true }
    render(<App><Agenda /></App>)
    expect(await screen.findByRole('heading', { name: 'Hoy' }, { timeout: 15000 })).toBeInTheDocument()
    expect(screen.queryByText(/verificación en 2 pasos/i)).not.toBeInTheDocument()
  })

  it('T18: con aal1 y sin staff activo muestra sin acceso (sin pedir código)', async () => {
    fake.session = { user: { id: 'u1' } }
    render(<App><p>Contenido</p></App>)
    expect(await screen.findByRole('heading', { name: 'Sin acceso' })).toBeInTheDocument()
  })

  it('el CEO con aal1 y sin factor debe activar el código de 2 pasos', async () => {
    fake.session = { user: { id: 'u1' } }
    fake.staff = { role: 'ceo', full_name: 'CEO QA', active: true }
    render(<App><p>Contenido</p></App>)
    expect(await screen.findByRole('heading', { name: 'Activa la verificación en 2 pasos' })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: /código QR/i })).toBeInTheDocument()
  })

  it('el CEO con aal1 y factor verificado debe escribir el código', async () => {
    fake.session = { user: { id: 'u1' } }
    fake.staff = { role: 'ceo', full_name: 'CEO QA', active: true }
    fake.aal = { currentLevel: 'aal1', nextLevel: 'aal2' }
    fake.factors = [{ id: 'f1', status: 'verified' }]
    render(<App><p>Contenido</p></App>)
    expect(await screen.findByRole('heading', { name: 'Código de verificación' })).toBeInTheDocument()
    expect(screen.getByLabelText('Código de 6 dígitos')).toHaveAttribute('inputmode', 'numeric')
  })

  it('con aal2 pero sin staff activo muestra sin acceso', async () => {
    fake.session = { user: { id: 'u1' } }
    fake.aal = { currentLevel: 'aal2', nextLevel: 'aal2' }
    fake.factors = [{ id: 'f1', status: 'verified' }]
    render(<App><p>Contenido</p></App>)
    expect(await screen.findByRole('heading', { name: 'Sin acceso' })).toBeInTheDocument()
  })

  it('con aal2 y staff activo abre la agenda de hoy', async () => {
    fake.session = { user: { id: 'u1' } }
    fake.aal = { currentLevel: 'aal2', nextLevel: 'aal2' }
    fake.factors = [{ id: 'f1', status: 'verified' }]
    fake.staff = { role: 'owner', full_name: 'Nicole QA', active: true }
    render(<App><Agenda /></App>)
    expect(await screen.findByRole('heading', { name: 'Hoy' }, { timeout: 15000 })).toBeInTheDocument()
  })

  it('el enlace de invitación lleva a crear contraseña', async () => {
    fake.session = { user: { id: 'u1' } }
    window.history.pushState({}, '', '/bienvenida')
    render(<App><p>Contenido</p></App>)
    expect(await screen.findByRole('heading', { name: 'Crea tu contraseña' })).toBeInTheDocument()
  })
})

describe('Next.js App Router (migracion-nextjs S1, S2)', () => {
  it('cada menú es una página del App Router con la misma URL de antes', () => {
    const pages = Object.keys(import.meta.glob('../app/**/page.tsx'))
      .map((f) => f.replace('../app', '').replace(/\/\([^)]+\)/g, '').replace(/\/?page\.tsx$/, '') || '/')
      .sort()
    expect(pages).toEqual(['/', '/[...resto]', '/ajustes', '/bienvenida', '/clientes', '/contabilidad', '/devoluciones', '/inbox', '/inventario', '/servicios'])
  })

  it('la sesión y el menú flotante están en el layout: con sesión lista muestra la página y el menú', async () => {
    fake.session = { user: { id: 'u1' } }
    fake.staff = { role: 'owner', full_name: 'Nicole QA', active: true }
    render(<App><p>Contenido</p></App>)
    expect(await screen.findByText('Contenido')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toBeInTheDocument()
  })

  it('sin sesión el layout muestra el login y no la página', async () => {
    render(<App><p>Contenido</p></App>)
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.queryByText('Contenido')).not.toBeInTheDocument()
  })

  it('la app ya no usa React Router', () => {
    const fuentes = import.meta.glob(['./**/*.tsx', './**/*.ts', '../app/**/*.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const conRouter = Object.entries(fuentes).filter(([f, src]) => !f.includes('.test.') && src.includes("from 'react-router'")).map(([f]) => f)
    expect(conRouter).toEqual([])
  })
})
