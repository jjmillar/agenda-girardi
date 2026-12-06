import type { PaymentMethod } from '../../lib/payments'

export type Status = 'agendada' | 'confirmada' | 'completada' | 'no_asistio' | 'anulada'

export const STATUS_LABEL: Record<Status, string> = {
  agendada: 'Agendada', confirmada: 'Confirmada', completada: 'Completada', no_asistio: 'No asistió', anulada: 'Anulada',
}

export interface Appointment {
  id: string
  starts_at: string
  ends_at: string
  status: Status
  price: number
  notes: string | null
  payment_method?: PaymentMethod | null
  gift_card_id?: string | null
  gift_card_amount?: number
  gift_card?: { code: string } | null
  client: { id: string; first_names: string; last_name_p: string | null } | null
  service: { id: string; name: string; color: string | null } | null
  professional: { id: string; full_name: string } | null
  sede: { id: string; name: string } | null
}

export const clientName = (c: Appointment['client']) => (c ? [c.first_names, c.last_name_p].filter(Boolean).join(' ') : 'Sin cliente')
