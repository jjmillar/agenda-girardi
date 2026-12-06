// Permisos por rol (S6). Espejo de la base: la seguridad real la imponen RLS y las RPC; esto solo decide qué mostrar.
export type Role = 'ceo' | 'admin' | 'owner'

export type Action =
  | 'create.cita' | 'create.cliente' | 'create.servicio' | 'create.producto'
  | 'create.profesional' | 'create.sede' | 'create.usuario'
  | 'create.devolucion' | 'create.movimiento' | 'create.giftcard'
  | 'clinical.read' | 'inbox' | 'manage.catalog' | 'manage.users' | 'manage.meta'
  | 'accounting' | 'refunds' | 'refunds.decide' | 'giftcards.manage'

const ALL: Role[] = ['ceo', 'admin', 'owner']
const MANAGERS: Role[] = ['ceo', 'admin']
const CEO: Role[] = ['ceo']
const BOOKS: Role[] = ['ceo', 'owner'] // contabilidad (decisión del usuario, 2026-12-04)

const RULES: Record<Action, Role[]> = {
  'create.cita': ALL,
  'create.cliente': ALL,
  'clinical.read': ALL,
  inbox: ALL,
  refunds: ALL,
  'create.devolucion': ALL,
  'create.giftcard': ALL, // giftcards: todo el equipo vende; solo el CEO anula, extiende y reenvía
  'giftcards.manage': CEO,
  accounting: BOOKS,
  'create.movimiento': BOOKS,
  'refunds.decide': CEO,
  'create.servicio': MANAGERS,
  'create.producto': MANAGERS,
  'create.profesional': MANAGERS,
  'create.sede': MANAGERS,
  'manage.catalog': MANAGERS,
  'create.usuario': CEO,
  'manage.users': CEO,
  'manage.meta': CEO,
}

export const can = (role: Role | null | undefined, action: Action) => !!role && RULES[action].includes(role)

export type CreateKey = 'cita' | 'cliente' | 'giftcard' | 'devolucion' | 'movimiento' | 'servicio' | 'producto' | 'profesional' | 'sede' | 'usuario'

const CREATE: { key: CreateKey; label: string; action: Action }[] = [
  { key: 'cita', label: 'Cita', action: 'create.cita' },
  { key: 'cliente', label: 'Cliente', action: 'create.cliente' },
  { key: 'giftcard', label: 'Giftcard', action: 'create.giftcard' },
  { key: 'devolucion', label: 'Devolución', action: 'create.devolucion' },
  { key: 'movimiento', label: 'Movimiento', action: 'create.movimiento' },
  { key: 'servicio', label: 'Servicio', action: 'create.servicio' },
  { key: 'producto', label: 'Producto', action: 'create.producto' },
  { key: 'profesional', label: 'Profesional', action: 'create.profesional' },
  { key: 'sede', label: 'Sede', action: 'create.sede' },
  { key: 'usuario', label: 'Usuario', action: 'create.usuario' },
]

export const createOptions = (role: Role | null | undefined) => CREATE.filter((o) => can(role, o.action))

export const ROLE_LABEL: Record<Role, string> = { ceo: 'CEO', admin: 'Admin', owner: 'Owner' }
