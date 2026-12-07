import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mock, resetMock, supabaseMock } from '../../test/supabaseMock'

vi.mock('../../lib/supabase', () => ({ supabase: supabaseMock }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ role: 'owner', can: () => true }) }))

const { Clientes } = await import('./Clientes')
const { ClienteDialog } = await import('./ClienteDialog')
const { FichaSheet } = await import('./FichaSheet')
const { rutValido, rutFormato } = await import('../../lib/rut')

const ANA = { id: 'c1', first_names: 'Ana', last_name_p: 'QA', last_name_m: 'Test', rut: '12345678-5', phone: '+56911111111', email: null, consent_data: true, consent_photos: false, consent_marketing: false }
const note = (i: number, extra = {}) => ({ id: `n${i}`, body: `Sesión ${i}`, product: null, lot: null, appointment_id: null, corrects_note_id: null, created_at: `2026-11-0${i}T12:00:00Z`, author_name: 'Nicole', ...extra })

beforeEach(() => resetMock({ clients: [ANA], appointments: [], client_files: [] }))

describe('T11 RUT', () => {
  it('valida el dígito verificador y da formato', () => {
    expect(rutValido('12.345.678-5')).toBe(true)
    expect(rutValido('7.654.321-6')).toBe(true)
    expect(rutValido('12.345.678-0')).toBe(false)
    expect(rutValido('abc')).toBe(false)
    expect(rutFormato('123456785')).toBe('12.345.678-5')
  })
})

describe('T11 lista de clientes (S4)', () => {
  it('lista y busca; la búsqueda queda en la sesión', async () => {
    render(<MemoryRouter><Clientes /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1, name: 'Clientes' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Ana QA Test/ })).toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar cliente' }), { target: { value: 'ana' } })
    expect(JSON.parse(sessionStorage.getItem('ag.clientes.q')!)).toBe('ana')
  })
})

describe('Clientes: carga al bajar', () => {
  it('trae de a 50 y pide la siguiente página cuando el final de la lista se ve', async () => {
    let visible: ((e: { isIntersecting: boolean }[]) => void) | undefined
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof visible) { visible = cb } observe() {} disconnect() {} unobserve() {} })
    const many = Array.from({ length: 120 }, (_, i) => ({ ...ANA, id: `c${i}`, first_names: `Cliente ${String(i).padStart(3, '0')}` }))
    resetMock({ clients: many })
    render(<MemoryRouter><Clientes /></MemoryRouter>)
    expect(await screen.findByRole('button', { name: /Cliente 049/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cliente 050/ })).not.toBeInTheDocument()
    act(() => visible!([{ isIntersecting: true }]))
    expect(await screen.findByRole('button', { name: /Cliente 099/ })).toBeInTheDocument()
    act(() => visible!([{ isIntersecting: true }]))
    expect(await screen.findByRole('button', { name: /Cliente 119/ })).toBeInTheDocument()
    expect(mock.writes.filter((w) => w.op === 'range').map((w) => w.values)).toEqual([[0, 49], [50, 99], [100, 149]])
    vi.unstubAllGlobals()
  })
})

describe('T11 pop-up de cliente', () => {
  it('rechaza un RUT inválido sin escribir en la base', async () => {
    render(<ClienteDialog open onClose={() => {}} />)
    fireEvent.change(screen.getByLabelText('Nombres'), { target: { value: 'Bea' } })
    fireEvent.change(screen.getByLabelText('RUT'), { target: { value: '12.345.678-0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cliente' }))
    expect(await screen.findByText('RUT inválido: revisa el dígito verificador')).toBeInTheDocument()
    expect(screen.getByLabelText('RUT')).toHaveAttribute('aria-invalid', 'true')
    expect(mock.writes.filter((w) => w.table === 'clients')).toHaveLength(0)
  })

  it('crea con consentimientos como switches', async () => {
    const onClose = vi.fn()
    render(<ClienteDialog open onClose={onClose} />)
    fireEvent.change(screen.getByLabelText('Nombres'), { target: { value: 'Bea' } })
    fireEvent.change(screen.getByLabelText('RUT'), { target: { value: '12.345.678-5' } })
    fireEvent.click(screen.getByRole('switch', { name: /tratamiento de sus datos/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cliente' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(mock.writes.find((w) => w.table === 'clients')?.values).toMatchObject({ first_names: 'Bea', rut: '12.345.678-5', consent_data: true })
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})

describe('T11 ficha clínica', () => {
  beforeEach(() => {
    mock.rpc.open_clinical_record = { record: { allergies: 'Penicilina', fitzpatrick: 3 }, notes_total: 5, notes: [note(5, { corrects_note_id: 'n1' }), note(4), note(3)] }
  })

  it('se abre con la RPC (deja registro), muestra 3 evoluciones y "Mostrar más"', async () => {
    render(<MemoryRouter><FichaSheet clientId="c1" onClose={() => {}} /></MemoryRouter>)
    expect(await screen.findByText('Penicilina')).toBeInTheDocument()
    const call = mock.writes.find((w) => w.table === 'rpc:open_clinical_record')
    expect(call?.values).toMatchObject({ p_client: 'c1', p_notes_limit: 3, p_notes_offset: 0 })
    const list = screen.getByRole('list', { name: 'Evoluciones' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(within(list).getByText('Corrige una evolución anterior')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar más (2)' }))
    await waitFor(() => expect(mock.writes.filter((w) => w.table === 'rpc:open_clinical_record').at(-1)?.values)
      .toMatchObject({ p_notes_limit: 10, p_notes_offset: 3 }))
  })

  it('las evoluciones no se editan: se corrigen con una nueva', async () => {
    render(<MemoryRouter><FichaSheet clientId="c1" onClose={() => {}} /></MemoryRouter>)
    await screen.findByText('Penicilina')
    expect(screen.queryByRole('button', { name: /editar evoluci/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Corregir' })[1])
    fireEvent.change(screen.getByLabelText('Nueva evolución'), { target: { value: 'Corrige: fue peeling' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar evolución' }))
    await waitFor(() => expect(mock.writes.find((w) => w.table === 'rpc:add_clinical_note')?.values)
      .toMatchObject({ p_client: 'c1', p_body: 'Corrige: fue peeling', p_corrects: 'n4' }))
  })
})
