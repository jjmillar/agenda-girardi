import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { can, type Role } from '../../auth/permissions'
import { mock, resetMock, supabaseMock } from '../../test/supabaseMock'

const auth = vi.hoisted(() => ({ role: 'admin' as Role }))
vi.mock('../../lib/supabase', () => ({ supabase: supabaseMock }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ role: auth.role, can: (a: Parameters<typeof can>[1]) => can(auth.role, a) }) }))

const { Inventario } = await import('./Inventario')
const { MovimientoDialog } = await import('./MovimientoDialog')
const { Servicios } = await import('../servicios/Servicios')
const { ServicioDialog } = await import('../servicios/ServicioDialog')

const SEDES = [{ id: 's1', name: 'Santiago' }, { id: 's2', name: 'Calama' }]
const ITEMS = [
  { id: 'i1', name: 'Ácido hialurónico 1 ml', sku: 'AH-1', unit: 'jeringa', cost: 90000, min_stock: 5, active: true },
  { id: 'i2', name: 'Gasas estériles', sku: null, unit: 'paquete', cost: 1500, min_stock: 10, active: true },
]
const STOCK = [
  { item_id: 'i1', sede_id: 's1', quantity: 2, low: true },
  { item_id: 'i2', sede_id: 's1', quantity: 40, low: false },
  { item_id: 'i1', sede_id: 's2', quantity: 8, low: false },
  { item_id: 'i2', sede_id: 's2', quantity: 12, low: false },
]
const SERVICES = [{ id: 'v1', name: 'Relleno de labios', category: 'Inyectables', duration_min: 45, price: 180000, description: null, color: '#d86b9a', active: true,
  service_items: [{ item_id: 'i1', quantity: 1 }] }]

beforeEach(() => {
  auth.role = 'admin'
  resetMock({ sedes: SEDES, inventory_items: ITEMS, inventory_stock: STOCK, inventory_movements: [], services: SERVICES })
  localStorage.setItem('ag.inventario.sede', JSON.stringify('s1'))
})

const renderInv = () => render(<MemoryRouter><Inventario /></MemoryRouter>)

describe('T12 inventario (S5)', () => {
  it('destaca el stock bajo de la sede elegida', async () => {
    renderInv()
    const row = await screen.findByRole('button', { name: /Ácido hialurónico 1 ml/ })
    expect(within(row).getByText('Stock bajo')).toBeInTheDocument()
    expect(within(row).getByText('2')).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: /Gasas estériles/ })).queryByText('Stock bajo')).not.toBeInTheDocument()
    expect(screen.getByText('1 producto con stock bajo')).toBeInTheDocument()
  })

  it('cambiar de sede recalcula y queda guardado', async () => {
    renderInv()
    await screen.findByRole('button', { name: /Ácido hialurónico 1 ml/ })
    fireEvent.change(screen.getByRole('combobox', { name: 'Sede' }), { target: { value: 's2' } })
    expect(JSON.parse(localStorage.getItem('ag.inventario.sede')!)).toBe('s2')
    expect(screen.queryByText('Stock bajo')).not.toBeInTheDocument()
  })

  it('nicole ve el inventario pero no puede editar ni registrar movimientos', async () => {
    auth.role = 'nicole'
    renderInv()
    fireEvent.click(await screen.findByRole('button', { name: /Ácido hialurónico 1 ml/ }))
    expect(await screen.findByRole('heading', { name: 'Ácido hialurónico 1 ml' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Nuevo producto/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Registrar movimiento' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar producto' })).not.toBeInTheDocument()
  })

  it('el admin registra un traspaso como dos movimientos en una sola escritura', async () => {
    const onClose = vi.fn()
    render(<MovimientoDialog open item={ITEMS[0]} sedes={SEDES} sedeId="s2" onClose={onClose} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Traspaso' }))
    fireEvent.change(screen.getByLabelText('Hacia'), { target: { value: 's1' } })
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar movimiento' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const w = mock.writes.filter((x) => x.table === 'inventory_movements')
    expect(w).toHaveLength(1)
    expect(w[0].values).toEqual([
      expect.objectContaining({ item_id: 'i1', sede_id: 's2', delta: -3, reason: 'traspaso' }),
      expect.objectContaining({ item_id: 'i1', sede_id: 's1', delta: 3, reason: 'traspaso' }),
    ])
  })

  it('una compra no puede ser negativa', async () => {
    render(<MovimientoDialog open item={ITEMS[0]} sedes={SEDES} sedeId="s1" onClose={() => {}} />)
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '-2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar movimiento' }))
    expect(await screen.findByText('La cantidad debe ser mayor que cero')).toBeInTheDocument()
    expect(mock.writes).toHaveLength(0)
  })
})

describe('T12 servicios', () => {
  it('nicole ve los servicios con sus insumos, sin botones de editar', async () => {
    auth.role = 'nicole'
    render(<MemoryRouter><Servicios /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /Relleno de labios/ }))
    expect(await screen.findByText('Ácido hialurónico 1 ml')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Guardar servicio' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Nuevo/ })).not.toBeInTheDocument()
  })

  it('el admin guarda el servicio y sus insumos', async () => {
    const onClose = vi.fn()
    render(<ServicioDialog open onClose={onClose} />)
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Peeling' } })
    fireEvent.change(screen.getByLabelText('Duración (min)'), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('Precio'), { target: { value: '40.000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar insumo' }))
    fireEvent.change(await screen.findByLabelText('Insumo 1'), { target: { value: 'i2' } })
    fireEvent.change(screen.getByLabelText('Cantidad del insumo 1'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar servicio' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(mock.writes.find((w) => w.table === 'services')?.values).toMatchObject({ name: 'Peeling', duration_min: 30, price: 40000 })
    expect(mock.writes.find((w) => w.table === 'service_items' && w.op === 'upsert')?.values).toEqual([{ service_id: 'new-id', item_id: 'i2', quantity: 2 }])
  })
})
