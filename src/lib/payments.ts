// Medios de pago (mismos valores que el check de la base).
export type PaymentMethod = 'efectivo' | 'debito' | 'credito' | 'transferencia' | 'otro'
export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo', debito: 'Débito', credito: 'Crédito', transferencia: 'Transferencia', otro: 'Otro',
}
export const PAYMENT_METHODS = Object.keys(PAYMENT_LABEL) as PaymentMethod[]
