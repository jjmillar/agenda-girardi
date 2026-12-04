import type { PaymentMethod } from '../../lib/payments'

export type RefundStatus = 'pendiente' | 'aprobada' | 'rechazada' | 'pagada'
export const REFUND_STATUS: Record<RefundStatus, string> = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada', pagada: 'Pagada' }

export interface Refund {
  id: string
  status: RefundStatus
  contact_name: string
  contact_phone: string | null
  contact_email: string | null
  amount: number
  reason: string
  details: string | null
  sede_id: string | null
  decision_note: string | null
  decided_by: string | null
  decided_at: string | null
  paid_on: string | null
  paid_method: PaymentMethod | null
  paid_by: string | null
  created_by: string | null
  created_at: string
}

export const REFUND_SELECT = 'id, status, contact_name, contact_phone, contact_email, amount, reason, details, sede_id, decision_note, decided_by, decided_at, paid_on, paid_method, paid_by, created_by, created_at'
