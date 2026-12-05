import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { can, type Role } from '../../auth/permissions'
import { todayISO } from '../../lib/dates'
import { mock, resetMock, supabaseMock } from '../../test/supabaseMock'

const auth = vi.hoisted(() => ({ role: 'admin' as Role }))
vi.mock('../../lib/supabase', () => ({ supabase: supabaseMock }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ role: auth.role, can: (a: Parameters<typeof can>[1]) => can(auth.role, a) }) }))

const { Devoluciones, DevolucionesSection } = await import('./Devoluciones')

const R = (id: string, status: string, extra: object = {}) => ({
  id, status, contact_name: 'Ana QA', contact_phone: '+56911111111', contact_email: 'ana@example.com',
  amount: 49900, reason: 'No pudo asistir por enfermedad', details: 'Avisó con 2 días', sede_id: 's1', client_id: null, appointment_id: null,
  decision_note: null, decided_by: null, decided_at: null, paid_on: null, paid_method: null, paid_by: null,
  created_by: 'u1', created_at: '2026-12-04T13:00:00Z', ...extra,
})

beforeEach(() => {
  auth.role = 'admin'
  resetMock({
    sedes: [{ id: 's1', name: 'Santiago' }],
    staff: [{ user_id: 'u1', full_name: 'Admin QA' }, { user_id: 'u0', full_name: 'CEO QA' }],
    refunds: [R('r1', 'pendiente')],
    refund_notes: [{ id: 'n1', refund_id: 'r1', body: 'Llamé a la clienta', author: 'u1', created_at: '2026-12-04T14:00:00Z' }],
  })
  localStorage.removeItem('ag.devoluciones.estado')
})

const renderPage = () => render(<MemoryRouter><Devoluciones /></MemoryRouter>)
// CEO y Owner gestionan las devoluciones dentro de Contabilidad (D1).
const renderSection = () => render(<MemoryRouter><DevolucionesSection /></MemoryRouter>)

describe('C3 devoluciones (UI)', () => {
  it('la tarjeta muestra contacto, monto, estado, motivo y quién la creó', async () => {
    renderPage()
    const card = await screen.findByRole('button', { name: /Ana QA/ })
    expect(within(card).getByText('$49.900')).toBeInTheDocument()
    expect(within(card).getByText('Pendiente')).toBeInTheDocument()
    expect(within(card).getByText('No pudo asistir por enfermedad')).toBeInTheDocument()
    expect(within(card).getByText(/Creada por Admin QA/)).toBeInTheDocument()
    expect(screen.getByText('1 pendiente')).toBeInTheDocument()
  })

  it('el filtro de estado queda guardado', async () => {
    renderPage()
    await screen.findByRole('button', { name: /Ana QA/ })
    fireEvent.change(screen.getByRole('combobox', { name: 'Estado' }), { target: { value: 'pagada' } })
    expect(screen.queryByRole('button', { name: /Ana QA/ })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('ag.devoluciones.estado')!)).toBe('pagada')
  })

  it('cualquiera crea un caso con contacto y motivo', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Nueva devolución' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nueva devolución' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear caso' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Escribe el nombre del contacto')
    fireEvent.change(within(dialog).getByLabelText('Nombre del contacto'), { target: { value: 'Bea QA' } })
    fireEvent.change(within(dialog).getByLabelText('Teléfono'), { target: { value: '+56922222222' } })
    fireEvent.change(within(dialog).getByLabelText('Monto a devolver'), { target: { value: '20.000' } })
    fireEvent.change(within(dialog).getByLabelText('¿Por qué la solicita?'), { target: { value: 'Reacción alérgica' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear caso' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'refunds')?.values)
      .toMatchObject({ contact_name: 'Bea QA', contact_phone: '+56922222222', amount: 20000, reason: 'Reacción alérgica' }))
  })

  it('el equipo agrega notas de seguimiento, pero no decide', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Ana QA/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Ana QA' })
    expect(await within(dialog).findByText('Llamé a la clienta')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Corresponde' })).not.toBeInTheDocument()
    expect(within(dialog).getByText(/Solo el CEO decide/)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Nueva nota'), { target: { value: 'Revisé la cita' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Agregar nota' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'refund_notes')?.values).toEqual({ refund_id: 'r1', body: 'Revisé la cita' }))
  })

  it('el CEO decide si corresponde, con su evaluación', async () => {
    auth.role = 'ceo'
    renderSection()
    fireEvent.click(await screen.findByRole('button', { name: /Ana QA/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Ana QA' })
    fireEvent.change(within(dialog).getByLabelText('Evaluación'), { target: { value: 'Avisó a tiempo' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Corresponde' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'rpc:decide_refund')?.values)
      .toEqual({ p_refund: 'r1', p_approve: true, p_note: 'Avisó a tiempo' }))
  })

  it('el CEO marca pagada una devolución aprobada', async () => {
    auth.role = 'ceo'
    mock.tables.refunds = [R('r1', 'aprobada', { decided_by: 'u0', decision_note: 'Avisó a tiempo', decided_at: '2026-12-04T15:00:00Z' })]
    renderSection()
    const card = await screen.findByRole('button', { name: /Ana QA/ })
    expect(within(card).getByText(/Resuelta por CEO QA/)).toBeInTheDocument()
    fireEvent.click(card)
    const dialog = await screen.findByRole('dialog', { name: 'Ana QA' })
    expect(within(dialog).getByText('Avisó a tiempo')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Marcar pagada' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'rpc:mark_refund_paid')?.values)
      .toEqual({ p_refund: 'r1', p_method: 'transferencia', p_paid_on: todayISO() }))
  })

  it('D1: CEO y Owner que abren /devoluciones llegan a Contabilidad', async () => {
    auth.role = 'owner'
    render(<MemoryRouter initialEntries={['/devoluciones']}><Routes>
      <Route path="/devoluciones" element={<Devoluciones />} />
      <Route path="/contabilidad" element={<p>Página Contabilidad</p>} />
    </Routes></MemoryRouter>)
    expect(await screen.findByText('Página Contabilidad')).toBeInTheDocument()
  })

  it('D1: la sección muestra 3 casos y luego de a 10', async () => {
    auth.role = 'ceo'
    mock.tables.refunds = Array.from({ length: 5 }, (_, i) => R(`r${i}`, 'pendiente', { contact_name: `Caso ${i}`, created_at: `2026-12-0${i + 1}T13:00:00Z` }))
    renderSection()
    await screen.findByRole('button', { name: /Caso 4/ })
    expect(screen.getAllByRole('button', { name: /Caso/ })).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar más' }))
    expect(screen.getAllByRole('button', { name: /Caso/ })).toHaveLength(5)
  })
})
