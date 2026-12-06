import type { PaymentMethod } from '../../lib/payments'

export type Kind = 'ingreso' | 'egreso'
export type Source = 'manual' | 'cita' | 'devolucion' | 'giftcard'

// Mismas listas que el check de la base (20261204000010_contabilidad.sql).
export const CATEGORIES: Record<Kind, string[]> = {
  ingreso: ['Citas', 'Venta de productos', 'Giftcards', 'Otros ingresos'],
  egreso: ['Arriendo', 'Insumos', 'Sueldos y honorarios', 'Publicidad', 'Servicios básicos', 'Comisiones y bancos', 'Impuestos', 'Devoluciones', 'Otros gastos'],
}
// A mano no se registran ingresos de citas o giftcards ni gastos de devoluciones: esos nacen solos.
export const MANUAL_CATEGORIES: Record<Kind, string[]> = {
  ingreso: CATEGORIES.ingreso.filter((c) => c !== 'Citas' && c !== 'Giftcards'),
  egreso: CATEGORIES.egreso.filter((c) => c !== 'Devoluciones'),
}

export interface Entry {
  id: string
  kind: Kind
  amount: number
  category: string
  occurred_on: string
  sede_id: string | null
  method: PaymentMethod | null
  note: string | null
  source: Source
  created_by: string | null
  created_at: string
  voided_at: string | null
  voided_by: string | null
  void_reason: string | null
}

/** "2026-12" → mes desplazado n meses. */
export function addMonths(ym: string, n: number) {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const MONTH = new Intl.DateTimeFormat('es-CL', { month: 'long', year: 'numeric' })
const MONTH_ONLY = new Intl.DateTimeFormat('es-CL', { month: 'long' })
const at = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1) }
export const monthLabel = (ym: string) => { const s = MONTH.format(at(ym)); return s.charAt(0).toUpperCase() + s.slice(1) }
export const monthName = (ym: string) => MONTH_ONLY.format(at(ym))

/** Monto con signo tipográfico (−, no guion) para que se lea bien. */
export const signed = (n: number, fmt: (n: number) => string) => (n < 0 ? `−${fmt(-n)}` : fmt(n))
