import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { can, type Role } from '../../auth/permissions'
import { mock, resetMock, supabaseMock } from '../../test/supabaseMock'

const auth = vi.hoisted(() => ({ role: 'nicole' as Role }))
vi.mock('../../lib/supabase', () => ({ supabase: supabaseMock }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ role: auth.role, can: (a: Parameters<typeof can>[1]) => can(auth.role, a) }) }))

const { Inbox } = await import('./Inbox')

const conv = (id: string, channel: string, name: string, at: string, unread = 0) =>
  ({ id, channel, external_id: `ext-${id}`, contact_name: name, client_id: null, client: null, last_message_at: at, last_message_preview: `Hola desde ${name}`, unread_count: unread })
const CONVS = [
  conv('k1', 'instagram', 'Camila', '2026-12-03T10:00:00Z'),
  conv('k2', 'whatsapp', 'Fernanda', '2026-12-03T12:00:00Z', 2),
  conv('k3', 'messenger', 'Javiera', '2026-12-02T09:00:00Z'),
]

beforeEach(() => {
  auth.role = 'nicole'
  resetMock({ conversations: CONVS, messages: [{ id: 'm1', direction: 'in', body: '¿Tienen hora mañana?', status: 'received', sent_at: '2026-12-03T12:00:00Z' }], clients: [] })
})
const renderInbox = () => render(<MemoryRouter><Inbox /></MemoryRouter>)

describe('T13 inbox unificado (S7)', () => {
  it('ordena por último mensaje y muestra el ícono del canal', async () => {
    renderInbox()
    const list = await screen.findByRole('list', { name: 'Conversaciones' })
    const rows = within(list).getAllByRole('button')
    expect(rows.map((r) => within(r).getByText(/^(Camila|Fernanda|Javiera)$/).textContent)).toEqual(['Fernanda', 'Camila', 'Javiera'])
    expect(within(rows[0]).getByRole('img', { name: 'WhatsApp' })).toBeInTheDocument()
    expect(within(rows[1]).getByRole('img', { name: 'Instagram' })).toBeInTheDocument()
    expect(within(rows[2]).getByRole('img', { name: 'Messenger' })).toBeInTheDocument()
    expect(within(rows[0]).getByLabelText('2 sin leer')).toBeInTheDocument()
  })

  it('el filtro por canal queda guardado', async () => {
    renderInbox()
    await screen.findByRole('list', { name: 'Conversaciones' })
    fireEvent.click(screen.getByRole('radio', { name: 'Instagram' }))
    expect(JSON.parse(localStorage.getItem('ag.inbox.canal')!)).toBe('instagram')
    expect(within(screen.getByRole('list', { name: 'Conversaciones' })).getAllByRole('button')).toHaveLength(1)
  })

  it('abrir el hilo lo marca leído y responder llama a meta-send', async () => {
    renderInbox()
    fireEvent.click(await screen.findByRole('button', { name: /Fernanda/ }))
    expect(await screen.findByText('¿Tienen hora mañana?')).toBeInTheDocument()
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'rpc:mark_conversation_read')?.values).toEqual({ p_conversation: 'k2' }))
    fireEvent.change(screen.getByLabelText('Respuesta'), { target: { value: 'Sí, a las 11:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await waitFor(() => expect(mock.invokes).toEqual([{ name: 'meta-send', body: { conversation_id: 'k2', text: 'Sí, a las 11:00' } }]))
  })

  it('sin conversaciones ni Meta conectado, el CEO ve cómo conectarlo', async () => {
    auth.role = 'ceo'
    resetMock({ conversations: [], meta_connection: [{ whatsapp_connected: false, instagram_connected: false, messenger_connected: false }] })
    renderInbox()
    expect(await screen.findByText('Conecta Meta en Ajustes para recibir mensajes')).toBeInTheDocument()
  })
})
