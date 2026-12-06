import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { can, type Role } from '../../auth/permissions'
import { addDays, todayISO } from '../../lib/dates'
import { mock, resetMock, supabaseMock } from '../../test/supabaseMock'

const auth = vi.hoisted(() => ({ role: 'admin' as Role }))
vi.mock('../../lib/supabase', () => ({ supabase: supabaseMock }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ role: auth.role, can: (a: Parameters<typeof can>[1]) => can(auth.role, a) }) }))

const { Servicios } = await import('./Servicios')
const { GiftcardDialog } = await import('./GiftcardDialog')

const G = (id: string, extra: object = {}) => ({
  id, code: `GG-AAAA-${id.toUpperCase().padStart(4, 'B')}`, amount: 50000, balance: 50000, buyer_client_id: null, buyer_name: 'Ana Pérez',
  buyer_phone: '+56911111111', buyer_email: 'ana@example.com', recipient_name: 'Bea Soto', recipient_email: 'bea@example.com',
  message: 'Feliz cumpleaños', sede_id: 's1', payment_method: 'transferencia', sold_on: todayISO(), expires_on: addDays(todayISO(), 365),
  send_email: true, email_sent_at: '2026-12-06T13:00:00Z', created_by: 'u1', created_at: '2026-12-06T13:00:00Z',
  voided_at: null, voided_by: null, void_reason: null, ...extra,
})

beforeEach(() => {
  auth.role = 'admin'
  resetMock({
    services: [{ id: 'sv1', name: 'Peeling', category: null, duration_min: 60, price: 40000, description: null, color: null, active: true, service_items: [] }],
    sedes: [{ id: 's1', name: 'Santiago' }],
    staff: [{ user_id: 'u1', full_name: 'Admin QA' }],
    gift_cards: [G('g1')],
    gift_card_movements: [{ id: 'm1', gift_card_id: 'g1', kind: 'venta', amount: 50000, appointment_id: null, note: null, created_by: 'u1', created_at: '2026-12-06T13:00:00Z' }],
  })
  localStorage.removeItem('ag.giftcards.estado')
})

const renderPage = () => render(<MemoryRouter><Servicios /></MemoryRouter>)

describe('S8 giftcards en Servicios', () => {
  it('la sección muestra código, saldo, estado y para quién es', async () => {
    renderPage()
    const card = await screen.findByRole('button', { name: /GG-AAAA-BBG1/ })
    expect(within(card).getByText('$50.000')).toBeInTheDocument()
    expect(within(card).getByText('Activa')).toBeInTheDocument()
    expect(within(card).getByText(/Ana Pérez para Bea Soto/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Giftcards' })).toBeInTheDocument()
  })

  it('estado calculado (vencida, agotada, anulada) y filtro guardado', async () => {
    mock.tables.gift_cards = [G('g1'), G('g2', { expires_on: addDays(todayISO(), -1), sold_on: addDays(todayISO(), -366) }),
      G('g3', { balance: 0 }), G('g4', { voided_at: '2026-12-06T14:00:00Z', voided_by: 'u0', balance: 0 })]
    renderPage()
    expect(within(await screen.findByRole('button', { name: /BBG2/ })).getByText('Vencida')).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: /BBG3/ })).getByText('Agotada')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Estado de la giftcard' }), { target: { value: 'anulada' } })
    expect(screen.queryByRole('button', { name: /BBG1/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /BBG4/ })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('ag.giftcards.estado')!)).toBe('anulada')
  })

  it('busca por código sin importar guiones ni mayúsculas, o por nombre', async () => {
    mock.tables.gift_cards = [G('g1'), G('g2', { buyer_name: 'Carla Ruiz', recipient_name: null })]
    renderPage()
    await screen.findByRole('button', { name: /BBG2/ })
    const search = screen.getByRole('searchbox', { name: 'Buscar giftcard' })
    fireEvent.change(search, { target: { value: 'gg aaaa bbg2' } })
    expect(screen.queryByRole('button', { name: /BBG1/ })).not.toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'bea' } })
    expect(screen.getByRole('button', { name: /BBG1/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /BBG2/ })).not.toBeInTheDocument()
  })

  it('muestra 3 y luego de a 10', async () => {
    mock.tables.gift_cards = Array.from({ length: 5 }, (_, i) => G(`g${i}`))
    renderPage()
    await screen.findByRole('button', { name: /BBG0/ })
    expect(screen.getAllByRole('button', { name: /GG-AAAA/ })).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar más giftcards' }))
    expect(screen.getAllByRole('button', { name: /GG-AAAA/ })).toHaveLength(5)
  })

  it('el detalle muestra saldo, historial, imprimir y WhatsApp; el admin no anula ni extiende', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /GG-AAAA-BBG1/ }))
    const dialog = await screen.findByRole('dialog', { name: 'GG-AAAA-BBG1' })
    expect(await within(dialog).findByText(/Venta/)).toBeInTheDocument()
    expect(within(dialog).getAllByText(/Admin QA/).length).toBeGreaterThan(0)
    expect(within(dialog).getByRole('button', { name: 'Imprimir' })).toBeInTheDocument()
    const wa = within(dialog).getByRole('link', { name: 'Compartir por WhatsApp' })
    expect(decodeURIComponent(wa.getAttribute('href')!)).toContain('GG-AAAA-BBG1')
    expect(within(dialog).queryByRole('button', { name: 'Anular giftcard' })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Extender vencimiento' })).not.toBeInTheDocument()
  })

  it('el CEO anula con motivo, extiende y reenvía el correo', async () => {
    auth.role = 'ceo'
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /GG-AAAA-BBG1/ }))
    const dialog = await screen.findByRole('dialog', { name: 'GG-AAAA-BBG1' })
    fireEvent.change(within(dialog).getByLabelText('Motivo'), { target: { value: 'Se vendió por error' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Anular giftcard' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'rpc:void_gift_card')?.values).toEqual({ p_card: 'g1', p_reason: 'Se vendió por error' }))
    const until = addDays(todayISO(), 400)
    fireEvent.change(within(dialog).getByLabelText('Nuevo vencimiento'), { target: { value: until } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Extender vencimiento' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'rpc:extend_gift_card')?.values).toEqual({ p_card: 'g1', p_expires: until, p_reason: 'Se vendió por error' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reenviar correo' }))
    await waitFor(() => expect(mock.invokes).toContainEqual({ name: 'gift-card-email', body: { gift_card_id: 'g1', resend: true } }))
  })
})

describe('S3 vender una giftcard', () => {
  it('valida el monto, sugiere el precio de un servicio, vende, envía el correo y muestra el código para entregar', async () => {
    mock.rpc.sell_gift_card = G('g9', { code: 'GG-ZZZZ-9999', amount: 40000, balance: 40000 })
    render(<MemoryRouter><GiftcardDialog open onClose={() => {}} /></MemoryRouter>)
    const dialog = await screen.findByRole('dialog', { name: 'Vender giftcard' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Vender' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('El monto debe estar entre $5.000 y $2.000.000')
    await within(dialog).findByRole('option', { name: /Peeling/ })
    fireEvent.change(within(dialog).getByLabelText('Usar el precio de un servicio'), { target: { value: 'sv1' } })
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('$40.000')
    fireEvent.change(within(dialog).getByLabelText('Quién compra'), { target: { value: 'Ana Pérez' } })
    fireEvent.change(within(dialog).getByLabelText('Correo de quien compra'), { target: { value: 'ana@example.com' } })
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Es un regalo' }))
    fireEvent.change(within(dialog).getByLabelText('Para'), { target: { value: 'Bea Soto' } })
    fireEvent.change(within(dialog).getByLabelText('Correo de quien la recibe'), { target: { value: 'bea@example.com' } })
    fireEvent.change(within(dialog).getByLabelText('Mensaje'), { target: { value: 'Feliz cumpleaños' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Vender' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'rpc:sell_gift_card')?.values).toEqual({
      p_amount: 40000, p_buyer_client: null, p_buyer_name: 'Ana Pérez', p_buyer_phone: null, p_buyer_email: 'ana@example.com',
      p_recipient_name: 'Bea Soto', p_recipient_email: 'bea@example.com', p_message: 'Feliz cumpleaños', p_sede: null,
      p_method: 'efectivo', p_send_email: true,
    }))
    expect(await within(dialog).findByText('GG-ZZZZ-9999')).toBeInTheDocument()
    expect(mock.invokes).toContainEqual({ name: 'gift-card-email', body: { gift_card_id: 'g9' } })
    expect(within(dialog).getByRole('link', { name: 'Compartir por WhatsApp' })).toBeInTheDocument()
  })

  it('sin correo no ofrece el envío', async () => {
    render(<MemoryRouter><GiftcardDialog open onClose={() => {}} /></MemoryRouter>)
    const dialog = await screen.findByRole('dialog', { name: 'Vender giftcard' })
    expect(within(dialog).queryByRole('switch', { name: 'Enviar por correo' })).not.toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Correo de quien compra'), { target: { value: 'ana@example.com' } })
    expect(within(dialog).getByRole('switch', { name: 'Enviar por correo' })).toBeInTheDocument()
  })
})
