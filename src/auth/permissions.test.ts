import { describe, expect, it } from 'vitest'
import { can, createOptions } from './permissions'

describe('permisos por rol (S6)', () => {
  it('nicole: agenda, clientes e inbox; no configura', () => {
    expect(can('nicole', 'create.cita')).toBe(true)
    expect(can('nicole', 'create.cliente')).toBe(true)
    expect(can('nicole', 'clinical.read')).toBe(true)
    expect(can('nicole', 'manage.catalog')).toBe(false)
    expect(can('nicole', 'manage.users')).toBe(false)
    expect(can('nicole', 'manage.meta')).toBe(false)
  })
  it('admin configura pero no usuarios ni Meta', () => {
    expect(can('admin', 'manage.catalog')).toBe(true)
    expect(can('admin', 'manage.users')).toBe(false)
    expect(can('admin', 'manage.meta')).toBe(false)
  })
  it('ceo puede todo', () => {
    for (const a of ['manage.catalog', 'manage.users', 'manage.meta', 'create.usuario'] as const) expect(can('ceo', a)).toBe(true)
  })
  it('opciones de "Crear": Cita primero, filtradas por rol', () => {
    expect(createOptions('nicole').map((o) => o.label)).toEqual(['Cita', 'Cliente'])
    expect(createOptions('admin').map((o) => o.label)).toEqual(['Cita', 'Cliente', 'Servicio', 'Producto', 'Profesional', 'Sede'])
    expect(createOptions('ceo').map((o) => o.label)).toEqual(['Cita', 'Cliente', 'Servicio', 'Producto', 'Profesional', 'Sede', 'Usuario'])
  })
})
