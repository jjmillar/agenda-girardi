// Giftcards (S1–S8): tipos y reglas compartidas por la sección de Servicios, la venta y el canje en la cita.
import { clp, fromISODate, todayISO } from '../../lib/dates'
import type { PaymentMethod } from '../../lib/payments'

export interface GiftCard {
  id: string
  code: string
  amount: number
  balance: number
  buyer_client_id: string | null
  buyer_name: string
  buyer_phone: string | null
  buyer_email: string | null
  recipient_name: string | null
  recipient_email: string | null
  message: string | null
  sede_id: string | null
  payment_method: PaymentMethod
  sold_on: string
  expires_on: string
  send_email: boolean
  email_sent_at: string | null
  created_by: string | null
  created_at: string
  voided_at: string | null
  voided_by: string | null
  void_reason: string | null
}

export interface GiftMove {
  id: string
  kind: 'venta' | 'canje' | 'devolucion_saldo' | 'extension' | 'anulacion'
  amount: number
  appointment_id: string | null
  note: string | null
  created_by: string | null
  created_at: string
}

export const GIFT_SELECT = 'id, code, amount, balance, buyer_client_id, buyer_name, buyer_phone, buyer_email, recipient_name, recipient_email, message, sede_id, payment_method, sold_on, expires_on, send_email, email_sent_at, created_by, created_at, voided_at, voided_by, void_reason'

export type GiftStatus = 'activa' | 'agotada' | 'vencida' | 'anulada'
export const GIFT_STATUS: Record<GiftStatus, string> = { activa: 'Activa', agotada: 'Agotada', vencida: 'Vencida', anulada: 'Anulada' }

export const MOVE_LABEL: Record<GiftMove['kind'], string> = {
  venta: 'Venta', canje: 'Canje en cita', devolucion_saldo: 'Saldo devuelto', extension: 'Vencimiento extendido', anulacion: 'Anulada',
}

const DMY = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric' })
/** «6 de diciembre de 2027»: el vencimiento siempre con año. */
export const dateWithYear = (iso: string) => DMY.format(fromISODate(iso.slice(0, 10)))

export const MIN_AMOUNT = 5000
export const MAX_AMOUNT = 2000000

/** Estado calculado: así una giftcard vence sola, sin tareas programadas. */
export function giftStatus(g: Pick<GiftCard, 'voided_at' | 'balance' | 'expires_on'>, today = todayISO()): GiftStatus {
  if (g.voided_at) return 'anulada'
  if (g.balance <= 0) return 'agotada'
  if (g.expires_on < today) return 'vencida'
  return 'activa'
}

/** El código se busca sin importar mayúsculas, espacios ni guiones. */
export const normCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

export function matchesGift(g: GiftCard, q: string) {
  const t = q.trim().toLowerCase()
  if (!t) return true
  const code = normCode(q)
  if (code.length >= 4 && normCode(g.code).includes(code)) return true
  return [g.buyer_name, g.recipient_name].some((n) => n?.toLowerCase().includes(t))
}

/** Texto para entregar la giftcard por WhatsApp (o copiar). */
export function shareText(g: Pick<GiftCard, 'code' | 'amount' | 'balance' | 'expires_on' | 'recipient_name' | 'buyer_name' | 'message'>) {
  return [
    `Giftcard Girardi Clínica${g.recipient_name ? ` para ${g.recipient_name}` : ''}`,
    ...(g.recipient_name ? [`De parte de ${g.buyer_name}`] : []),
    ...(g.message ? [`“${g.message}”`] : []),
    '',
    `Monto: ${clp(g.balance < g.amount ? g.balance : g.amount)}${g.balance < g.amount ? ` (saldo de ${clp(g.amount)})` : ''}`,
    `Código: ${g.code}`,
    `Válida hasta el ${dateWithYear(g.expires_on)}`,
    '',
    'Agenda tu hora y presenta este código al pagar: se descuenta en una o varias citas hasta agotar el saldo.',
  ].join('\n')
}

export const whatsappHref = (g: Parameters<typeof shareText>[0], phone?: string | null) =>
  `https://wa.me/${phone ? phone.replace(/\D/g, '') : ''}?text=${encodeURIComponent(shareText(g))}`
