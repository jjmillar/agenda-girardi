import { describe, expect, it } from 'vitest'
import { can, createOptions, ROLE_LABEL } from './permissions'

describe('permisos por rol (S6)', () => {
  it('nicole: agenda, clientes e inbox; no configura', () => {
    expect(can('owner', 'create.cita')).toBe(true)
    expect(can('owner', 'create.cliente')).toBe(true)
    expect(can('owner', 'clinical.read')).toBe(true)
    expect(can('owner', 'manage.catalog')).toBe(false)
    expect(can('owner', 'manage.users')).toBe(false)
    expect(can('owner', 'manage.meta')).toBe(false)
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
    expect(createOptions('owner').map((o) => o.label)).toEqual(['Cita', 'Cliente'])
    expect(createOptions('admin').map((o) => o.label)).toEqual(['Cita', 'Cliente', 'Servicio', 'Producto', 'Profesional', 'Sede'])
    expect(createOptions('ceo').map((o) => o.label)).toEqual(['Cita', 'Cliente', 'Servicio', 'Producto', 'Profesional', 'Sede', 'Usuario'])
  })

  it('C1: el perfil de Nicole se llama Owner', () => {
    expect(ROLE_LABEL.owner).toBe('Owner')
  })
})
