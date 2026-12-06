import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { can, type Role } from '../../auth/permissions'
import { mock, resetMock, supabaseMock } from '../../test/supabaseMock'

const auth = vi.hoisted(() => ({ role: 'owner' as Role }))
vi.mock('../../lib/supabase', () => ({ supabase: supabaseMock }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ role: auth.role, can: (a: Parameters<typeof can>[1]) => can(auth.role, a) }) }))

const { Contabilidad } = await import('./Contabilidad')

const E = (id: string, kind: string, amount: number, category: string, occurred_on: string, extra: object = {}) => ({
  id, kind, amount, category, occurred_on, sede_id: 's1', method: 'transferencia', note: null, source: 'manual',
  appointment_id: null, refund_id: null, created_by: 'u1', created_at: `${occurred_on}T12:00:00Z`, voided_at: null, voided_by: null, void_reason: null, ...extra,
})
const ENTRIES = [
  E('e1', 'ingreso', 40000, 'Citas', '2026-12-10', { source: 'cita', appointment_id: 'a1', method: 'debito', note: 'Cita completada' }),
  E('e2', 'egreso', 350000, 'Arriendo', '2026-12-01', { note: 'Diciembre' }),
  E('e3', 'ingreso', 15000, 'Venta de productos', '2026-12-05', { sede_id: 's2' }),
  E('e4', 'egreso', 10000, 'Insumos', '2026-12-03', { voided_at: '2026-12-04T10:00:00Z', voided_by: 'u1', void_reason: 'Duplicado' }),
  E('e5', 'ingreso', 100000, 'Citas', '2026-11-20', { source: 'cita', appointment_id: 'a0' }),
]

beforeEach(() => {
  auth.role = 'owner'
  resetMock({
    sedes: [{ id: 's1', name: 'Santiago' }, { id: 's2', name: 'Calama' }],
    staff: [{ user_id: 'u1', full_name: 'Nicole Vollaire' }],
    accounting_entries: ENTRIES,
    refunds: [
      { id: 'r1', status: 'pendiente', contact_name: 'Ana QA', contact_phone: null, contact_email: null, amount: 49900, reason: 'No pudo asistir', details: null,
        sede_id: 's1', client_id: null, appointment_id: null, decision_note: null, decided_by: null, decided_at: null, paid_on: null, paid_method: null, paid_by: null,
        created_by: 'u1', created_at: '2026-12-04T13:00:00Z' },
    ],
  })
  localStorage.removeItem('ag.devoluciones.estado')
  localStorage.setItem('ag.contabilidad.mes', JSON.stringify('2026-12'))
  localStorage.removeItem('ag.contabilidad.sede')
})

const renderPage = () => render(<MemoryRouter><Contabilidad /></MemoryRouter>)

describe('C2 contabilidad (UI)', () => {
  it('resume ingresos, gastos y resultado del mes, sin contar lo anulado, y lo compara con el mes anterior', async () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Contabilidad' })).toBeInTheDocument()
    const sum = await screen.findByRole('region', { name: 'Resumen del mes' })
    await waitFor(() => expect(within(sum).getByTestId('ingresos')).toHaveTextContent('$55.000'))
    expect(within(sum).getByTestId('gastos')).toHaveTextContent('$350.000')
    expect(within(sum).getByTestId('resultado')).toHaveTextContent('−$295.000')
    expect(within(sum).getByText(/noviembre/i)).toBeInTheDocument()
    const cats = screen.getByRole('region', { name: 'Por categoría' })
    expect(within(cats).getByText('Arriendo')).toBeInTheDocument()
    expect(within(cats).queryByText('Insumos')).not.toBeInTheDocument()
  })

  it('el mes y la sede elegidos quedan guardados y filtran', async () => {
    renderPage()
    const sum = await screen.findByRole('region', { name: 'Resumen del mes' })
    await waitFor(() => expect(within(sum).getByTestId('ingresos')).toHaveTextContent('$55.000'))
    fireEvent.change(screen.getByRole('combobox', { name: 'Sede' }), { target: { value: 's2' } })
    expect(within(sum).getByTestId('ingresos')).toHaveTextContent('$15.000')
    expect(JSON.parse(localStorage.getItem('ag.contabilidad.sede')!)).toBe('s2')
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(JSON.parse(localStorage.getItem('ag.contabilidad.mes')!)).toBe('2026-11')
  })

  it('lista los últimos movimientos (3, luego de a 10) y muestra lo anulado como anulado', async () => {
    renderPage()
    const list = await screen.findByRole('region', { name: 'Movimientos' })
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3))
    fireEvent.click(within(list).getByRole('button', { name: 'Mostrar más' }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    expect(within(list).getByText('Anulado')).toBeInTheDocument()
  })

  it('registra un gasto manual', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Nuevo movimiento' }))
    const dialog = await screen.findByRole('dialog', { name: 'Nuevo movimiento' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar movimiento' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Escribe el monto')
    fireEvent.change(within(dialog).getByLabelText('Monto'), { target: { value: '25.000' } })
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Categoría' }), { target: { value: 'Insumos' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar movimiento' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'accounting_entries')?.values)
      .toMatchObject({ kind: 'egreso', amount: 25000, category: 'Insumos' }))
  })

  it('anula un movimiento manual con su motivo; el de una cita se anula desde la cita', async () => {
    renderPage()
    const list = await screen.findByRole('region', { name: 'Movimientos' })
    fireEvent.click(await within(list).findByRole('button', { name: /Citas/ }))
    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/se anula desde la cita/i)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Anular movimiento' })).not.toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }))
    fireEvent.click(within(list).getByRole('button', { name: 'Mostrar más' }))
    fireEvent.click(within(list).getByRole('button', { name: /Arriendo/ }))
    dialog = await screen.findByRole('dialog', { name: 'Arriendo' })
    expect(within(dialog).getByText('Nicole Vollaire')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Motivo de la anulación'), { target: { value: 'Monto equivocado' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Anular movimiento' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'rpc:void_accounting_entry')?.values)
      .toEqual({ p_entry: 'e2', p_reason: 'Monto equivocado' }))
  })

  it('S4: la venta de una giftcard es un ingreso «Giftcards» que se anula desde la giftcard', async () => {
    mock.tables.accounting_entries = [E('e9', 'ingreso', 50000, 'Giftcards', '2026-12-06', { source: 'giftcard', gift_card_id: 'g1', note: 'Venta de giftcard GG-7KQM-4HXT' })]
    renderPage()
    const list = await screen.findByRole('region', { name: 'Movimientos' })
    fireEvent.click(await within(list).findByRole('button', { name: /Giftcards/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Giftcards' })
    expect(within(dialog).getByText('Venta de giftcard')).toBeInTheDocument()
    expect(within(dialog).getByText(/se anula desde la giftcard/i)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Anular movimiento' })).not.toBeInTheDocument()
  })

  it('D1: las devoluciones se gestionan dentro de Contabilidad, en la misma página', async () => {
    renderPage()
    const block = await screen.findByRole('region', { name: 'Devoluciones' })
    const card = await within(block).findByRole('button', { name: /Ana QA/ })
    expect(within(card).getByText('$49.900')).toBeInTheDocument()
    expect(within(block).getByText('1 pendiente')).toBeInTheDocument()
    fireEvent.click(within(block).getByRole('button', { name: 'Nueva devolución' }))
    expect(await screen.findByRole('dialog', { name: 'Nueva devolución' })).toBeInTheDocument()
  })
})
