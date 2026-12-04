import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { can, type Role } from '../../auth/permissions'
import { mock, resetMock, supabaseMock } from '../../test/supabaseMock'

const auth = vi.hoisted(() => ({ role: 'ceo' as Role }))
vi.mock('../../lib/supabase', () => ({ supabase: supabaseMock }))
vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({
    role: auth.role, can: (a: Parameters<typeof can>[1]) => can(auth.role, a),
    staff: { role: auth.role, full_name: 'QA', active: true },
    session: { user: { id: 'me', email: 'qa@example.com', factors: [{ status: 'verified' }] } },
    signOut: vi.fn(),
  }),
}))

const { Ajustes } = await import('./Ajustes')
const { resetInstallState } = await import('../../pwa/install')

const UA = navigator.userAgent
const setUA = (ua: string) => Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true })
const renderAjustes = () => render(<MemoryRouter><Ajustes /></MemoryRouter>)
const section = (name: string) => screen.queryByRole('group', { name })

beforeEach(() => {
  auth.role = 'ceo'
  resetInstallState()
  resetMock({
    staff: [{ user_id: 'me', full_name: 'QA', role: 'ceo', active: true }, { user_id: 'u2', full_name: 'Nicole', role: 'owner', active: true }],
    meta_connection: [{ whatsapp_connected: false, instagram_connected: false, messenger_connected: false, page_name: null, whatsapp_number: null }],
    sedes: [{ id: 's1', name: 'Santiago', address: null, phone: null, active: true }],
    professionals: [],
    clinic_settings: [{ id: 1, booking_policies: 'Reservas\nCon 4 horas de anticipación.', booking_email_enabled: true }],
  })
})
afterEach(() => setUA(UA))

describe('T14 instalar la app (S9)', () => {
  it('Android: usa beforeinstallprompt', async () => {
    setUA('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36')
    renderAjustes()
    const prompt = vi.fn().mockResolvedValue(undefined)
    const ev = Object.assign(new Event('beforeinstallprompt'), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) })
    act(() => { window.dispatchEvent(ev) })
    fireEvent.click(await screen.findByRole('button', { name: 'Instalar Agenda Girardi' }))
    expect(prompt).toHaveBeenCalled()
  })

  it('iOS: muestra las instrucciones de Safari', () => {
    setUA('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1')
    renderAjustes()
    const s = section('Instalar la app')!
    expect(within(s).getByText(/Agregar a inicio/)).toBeInTheDocument()
    expect(within(s).queryByRole('button', { name: 'Instalar Agenda Girardi' })).not.toBeInTheDocument()
  })
})

describe('T14 secciones por rol', () => {
  it('nicole solo ve Instalar, Mi cuenta y Tema', () => {
    auth.role = 'owner'
    renderAjustes()
    for (const s of ['Instalar la app', 'Políticas de reserva', 'Mi cuenta', 'Tema']) expect(section(s)).toBeInTheDocument()
    for (const s of ['Usuarios', 'Conexión con Meta', 'Sedes y profesionales']) expect(section(s)).not.toBeInTheDocument()
  })

  it('admin ve sedes y profesionales, pero no Usuarios ni Meta', () => {
    auth.role = 'admin'
    renderAjustes()
    expect(section('Sedes y profesionales')).toBeInTheDocument()
    expect(section('Usuarios')).not.toBeInTheDocument()
    expect(section('Conexión con Meta')).not.toBeInTheDocument()
  })

  it('el CEO invita con invite-staff y no puede cambiarse su propio rol', async () => {
    renderAjustes()
    const s = section('Usuarios')!
    fireEvent.click(within(s).getByText('Usuarios'))
    expect(await within(s).findByRole('combobox', { name: 'Rol de Nicole' })).toBeEnabled()
    expect(within(s).getByRole('combobox', { name: 'Rol de QA' })).toBeDisabled()
    fireEvent.change(within(s).getByRole('combobox', { name: 'Rol de Nicole' }), { target: { value: 'admin' } })
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'rpc:set_staff_role')?.values).toEqual({ p_user: 'u2', p_role: 'admin' }))
    fireEvent.click(within(s).getByRole('button', { name: 'Invitar usuario' }))
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'ana@example.com' } })
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ana' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar invitación' }))
    await waitFor(() => expect(mock.invokes).toEqual([{ name: 'invite-staff', body: { email: 'ana@example.com', full_name: 'Ana', role: 'admin' } }]))
  })
})

describe('C4 políticas de reserva', () => {
  it('el CEO edita el texto y el envío del correo', async () => {
    renderAjustes()
    fireEvent.click(screen.getByText('Políticas de reserva'))
    const s = section('Políticas de reserva')!
    const box = await within(s).findByLabelText('Texto de las políticas')
    await waitFor(() => expect(box).toHaveValue('Reservas\nCon 4 horas de anticipación.'))
    fireEvent.change(box, { target: { value: 'Llega 10 minutos antes.' } })
    fireEvent.click(within(s).getByRole('switch', { name: 'Enviar confirmación por correo al agendar' }))
    fireEvent.click(within(s).getByRole('button', { name: 'Guardar políticas' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'clinic_settings')?.values)
      .toEqual({ booking_policies: 'Llega 10 minutos antes.', booking_email_enabled: false }))
  })

  it('el resto del equipo las lee, sin editarlas', async () => {
    auth.role = 'owner'
    renderAjustes()
    fireEvent.click(screen.getByText('Políticas de reserva'))
    const s = section('Políticas de reserva')!
    expect(await within(s).findByText('Con 4 horas de anticipación.')).toBeInTheDocument()
    expect(within(s).queryByLabelText('Texto de las políticas')).not.toBeInTheDocument()
  })
})
