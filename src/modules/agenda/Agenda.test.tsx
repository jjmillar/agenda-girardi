import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mock, resetMock, supabaseMock } from '../../test/supabaseMock'
import { addDays, todayISO } from '../../lib/dates'

vi.mock('../../lib/supabase', () => ({ supabase: supabaseMock }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ role: 'owner', can: () => true }) }))

const { Agenda } = await import('./Agenda')
const { CitaDialog } = await import('./CitaDialog')
const { citaError } = await import('./citaError')

const at = (h: number, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString() }
const SEDE = { id: 's1', name: 'Santiago', active: true }
const FIX = {
  sedes: [SEDE],
  services: [{ id: 'sv1', name: 'Limpieza facial', duration_min: 60, price: 30000, active: true }],
  professionals: [{ id: 'p1', full_name: 'Dra. QA', active: true, professional_sedes: [{ sede_id: 's1' }] }],
  clients: [{ id: 'c1', first_names: 'Ana', last_name_p: 'QA', last_name_m: null, phone: '+56900000000', rut: null, email: 'ana@example.com' }],
}

beforeEach(() => resetMock({ ...FIX, appointments: [] }))

const renderAgenda = () => render(<MemoryRouter><Agenda /></MemoryRouter>)

describe('T10 agenda en lista (S1)', () => {
  it('abre en hoy con la fecha completa y estado vacío', async () => {
    renderAgenda()
    expect(screen.getByRole('heading', { level: 1, name: 'Hoy' })).toBeInTheDocument()
    const long = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
    expect(screen.getByText(new RegExp(long, 'i'))).toBeInTheDocument()
    expect(await screen.findByText('Sin citas para este día')).toBeInTheDocument()
  })

  it('cambiar de día se guarda en la sesión (una app recién abierta vuelve a hoy)', async () => {
    renderAgenda()
    fireEvent.click(screen.getByRole('button', { name: 'Día siguiente' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Mañana' })).toBeInTheDocument()
    expect(JSON.parse(sessionStorage.getItem('ag.agenda.date')!)).toBe(addDays(todayISO(), 1))
    fireEvent.click(screen.getByRole('button', { name: 'Ir a hoy' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Hoy' })).toBeInTheDocument()
  })

  it('lista las citas por hora con cliente, servicio, profesional y estado', async () => {
    mock.tables.appointments = [{
      id: 'a1', starts_at: at(10), ends_at: at(11), status: 'confirmada', price: 30000, notes: null,
      client: { id: 'c1', first_names: 'Ana', last_name_p: 'QA' },
      service: { id: 'sv1', name: 'Limpieza facial', color: null },
      professional: { id: 'p1', full_name: 'Dra. QA' },
      sede: SEDE,
    }]
    renderAgenda()
    const row = await screen.findByRole('button', { name: /Ana QA/ })
    expect(within(row).getByText('10:00')).toBeInTheDocument()
    expect(within(row).getByText('Limpieza facial')).toBeInTheDocument()
    expect(within(row).getByText('Dra. QA · Santiago')).toBeInTheDocument()
    expect(within(row).getByText('Confirmada')).toBeInTheDocument()
  })

  it('el filtro de sede queda guardado', async () => {
    renderAgenda()
    const select = await screen.findByRole('combobox', { name: 'Sede' })
    await waitFor(() => expect(within(select).getByRole('option', { name: 'Santiago' })).toBeInTheDocument())
    fireEvent.change(select, { target: { value: 's1' } })
    expect(JSON.parse(localStorage.getItem('ag.agenda.sede')!)).toBe('s1')
  })
})

describe('T10 pop-up de cita', () => {
  it('traduce los errores de la base a mensajes claros', () => {
    expect(citaError({ code: '23P01', message: 'conflicting key value violates exclusion constraint' }))
      .toBe('Ese profesional ya tiene una cita en ese horario')
    expect(citaError({ code: '23514', message: 'El profesional no atiende en esa sede' }))
      .toBe('El profesional no atiende en esa sede')
  })

  it('I3: si el horario se cruza con otra cita avisa y pide confirmar; luego agenda igual', async () => {
    const day = todayISO()
    mock.tables.appointments = [{ id: 'a9', starts_at: new Date(`${day}T10:30`).toISOString(), ends_at: new Date(`${day}T11:30`).toISOString(),
      status: 'confirmada', client: { first_names: 'Bea', last_name_p: 'QA' } }]
    const onClose = vi.fn()
    render(<CitaDialog open onClose={onClose} date={day} />)
    fireEvent.change(screen.getByLabelText('Cliente'), { target: { value: 'Ana' } })
    fireEvent.click(await screen.findByRole('option', { name: /Ana QA/ }))
    fireEvent.change(await screen.findByLabelText('Servicio'), { target: { value: 'sv1' } })
    fireEvent.change(screen.getByLabelText('Sede'), { target: { value: 's1' } })
    fireEvent.change(await screen.findByLabelText('Profesional'), { target: { value: 'p1' } })
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '10:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agendar' }))
    const warn = await screen.findByRole('alert')
    expect(warn).toHaveTextContent('Dra. QA ya tiene una cita que se cruza')
    expect(warn).toHaveTextContent('10:30–11:30 · Bea QA')
    expect(mock.writes.find((x) => x.table === 'appointments')).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'Agendar igual' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(mock.writes.find((x) => x.table === 'appointments')?.values)
      .toMatchObject({ client_id: 'c1', service_id: 'sv1', professional_id: 'p1', sede_id: 's1' })
  })

  it('cambiar el horario después del aviso vuelve a revisar el cruce', async () => {
    const day = todayISO()
    mock.tables.appointments = [{ id: 'a9', starts_at: new Date(`${day}T10:30`).toISOString(), ends_at: new Date(`${day}T11:30`).toISOString(),
      status: 'confirmada', client: { first_names: 'Bea', last_name_p: 'QA' } }]
    render(<CitaDialog open onClose={vi.fn()} date={day} />)
    fireEvent.change(screen.getByLabelText('Cliente'), { target: { value: 'Ana' } })
    fireEvent.click(await screen.findByRole('option', { name: /Ana QA/ }))
    fireEvent.change(await screen.findByLabelText('Servicio'), { target: { value: 'sv1' } })
    fireEvent.change(screen.getByLabelText('Sede'), { target: { value: 's1' } })
    fireEvent.change(await screen.findByLabelText('Profesional'), { target: { value: 'p1' } })
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '10:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agendar' }))
    await screen.findByRole('alert')
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '10:15' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agendar' })).toBeInTheDocument()
  })
})

describe('C2 medio de pago en la cita', () => {
  it('se elige en la cita y se guarda; al completar se envía junto con el estado', async () => {
    mock.tables.appointments = [{
      id: 'a1', starts_at: at(10), ends_at: at(11), status: 'confirmada', price: 30000, notes: null, payment_method: null,
      client: { id: 'c1', first_names: 'Ana', last_name_p: 'QA' },
      service: { id: 'sv1', name: 'Limpieza facial', color: null },
      professional: { id: 'p1', full_name: 'Dra. QA' },
      sede: SEDE,
    }]
    renderAgenda()
    fireEvent.click(await screen.findByRole('button', { name: /Ana QA/ }))
    const sel = await screen.findByRole('combobox', { name: 'Medio de pago' })
    fireEvent.change(sel, { target: { value: 'debito' } })
    await waitFor(() => expect(mock.writes.at(-1)).toMatchObject({ table: 'appointments', op: 'update', values: { payment_method: 'debito' } }))
    fireEvent.click(screen.getByRole('button', { name: 'Completar' }))
    await waitFor(() => expect(mock.writes.at(-1)?.values).toEqual({ status: 'completada', payment_method: 'debito' }))
  })
})

describe('S5 pagar con giftcard al completar', () => {
  const APPT = (extra: object = {}) => ({
    id: 'a1', starts_at: at(10), ends_at: at(11), status: 'confirmada', price: 30000, notes: null, payment_method: null,
    gift_card_id: null, gift_card_amount: 0, gift_card: null,
    client: { id: 'c1', first_names: 'Ana', last_name_p: 'QA' }, service: { id: 'sv1', name: 'Limpieza facial', color: null },
    professional: { id: 'p1', full_name: 'Dra. QA' }, sede: SEDE, ...extra,
  })
  const CARD = (extra: object = {}) => ({ id: 'g1', code: 'GG-7KQM-4HXT', amount: 50000, balance: 20000, expires_on: addDays(todayISO(), 200), voided_at: null, ...extra })
  const lookup = async (code: string) => {
    renderAgenda()
    fireEvent.click(await screen.findByRole('button', { name: /Ana QA/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Ana QA' })
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Pagar con giftcard' }))
    fireEvent.change(within(dialog).getByLabelText('Código de la giftcard'), { target: { value: code } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Buscar giftcard' }))
    return dialog
  }

  it('descuenta lo menor entre el saldo y el precio, muestra lo que queda por pagar y lo envía al completar', async () => {
    mock.tables.appointments = [APPT()]
    mock.tables.gift_cards = [CARD()]
    const dialog = await lookup('gg 7kqm 4hxt')
    expect(await within(dialog).findByText(/Se descuentan \$20\.000/)).toBeInTheDocument()
    expect(within(dialog).getByText(/Quedan \$10\.000 por pagar/)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Medio de pago' }), { target: { value: 'efectivo' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Completar' }))
    await waitFor(() => expect(mock.writes.at(-1)?.values).toEqual({ status: 'completada', payment_method: 'efectivo', gift_card_id: 'g1', gift_card_amount: 20000 }))
  })

  it('si cubre todo el precio, no queda nada por pagar', async () => {
    mock.tables.appointments = [APPT()]
    mock.tables.gift_cards = [CARD({ balance: 80000 })]
    const dialog = await lookup('GG-7KQM-4HXT')
    expect(await within(dialog).findByText(/Se descuentan \$30\.000/)).toBeInTheDocument()
    expect(within(dialog).getByText(/La giftcard cubre toda la cita/)).toBeInTheDocument()
  })

  it('una giftcard vencida o inexistente no se aplica y no deja completar con el interruptor activo', async () => {
    mock.tables.appointments = [APPT()]
    mock.tables.gift_cards = [CARD({ expires_on: addDays(todayISO(), -2) })]
    const dialog = await lookup('GG-7KQM-4HXT')
    expect(await within(dialog).findByText(/venció el/)).toBeInTheDocument()
    const before = mock.writes.length
    fireEvent.click(within(dialog).getByRole('button', { name: 'Completar' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/giftcard válida/)
    expect(mock.writes.length).toBe(before)
  })

  it('una cita completada con giftcard muestra el código y el monto canjeado', async () => {
    mock.tables.appointments = [APPT({ status: 'completada', gift_card_id: 'g1', gift_card_amount: 20000, gift_card: { code: 'GG-7KQM-4HXT' } })]
    renderAgenda()
    fireEvent.click(await screen.findByRole('button', { name: /Ana QA/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Ana QA' })
    expect(within(dialog).getByText(/GG-7KQM-4HXT · −\$20\.000/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('switch', { name: 'Pagar con giftcard' })).not.toBeInTheDocument()
  })
})

describe('C4 confirmación por correo al agendar', () => {
  const fill = async () => {
    fireEvent.change(screen.getByLabelText('Cliente'), { target: { value: 'Ana' } })
    fireEvent.click(await screen.findByRole('option', { name: /Ana QA/ }))
    fireEvent.change(await screen.findByLabelText('Servicio'), { target: { value: 'sv1' } })
    fireEvent.change(screen.getByLabelText('Sede'), { target: { value: 's1' } })
    fireEvent.change(await screen.findByLabelText('Profesional'), { target: { value: 'p1' } })
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '10:00' } })
  }

  it('si la clienta tiene correo, se envía la confirmación al agendar', async () => {
    const onClose = vi.fn()
    render(<CitaDialog open onClose={onClose} />)
    await fill()
    expect(screen.getByRole('switch', { name: 'Enviar confirmación por correo' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Agendar' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(mock.invokes).toEqual([{ name: 'booking-email', body: { appointment_id: 'new-id' } }])
  })

  it('se puede desactivar para esa cita', async () => {
    const onClose = vi.fn()
    render(<CitaDialog open onClose={onClose} />)
    await fill()
    fireEvent.click(screen.getByRole('switch', { name: 'Enviar confirmación por correo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Agendar' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(mock.invokes).toEqual([])
  })

  it('sin correo registrado no ofrece el envío', async () => {
    mock.tables.clients = [{ id: 'c1', first_names: 'Ana', last_name_p: 'QA', last_name_m: null, phone: null, rut: null, email: null }]
    render(<CitaDialog open onClose={vi.fn()} />)
    await fill()
    expect(screen.queryByRole('switch', { name: 'Enviar confirmación por correo' })).not.toBeInTheDocument()
    expect(screen.getByText(/no tiene correo/)).toBeInTheDocument()
  })
})
