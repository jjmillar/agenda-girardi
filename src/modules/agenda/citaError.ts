type PgError = { code?: string; message?: string } | null

/** Errores de la base (anti-choque, sede del profesional, permisos) a mensajes para el equipo. */
export function citaError(e: PgError) {
  if (!e) return ''
  if (e.code === '23P01') return 'Ese profesional ya tiene una cita en ese horario'
  if (e.message?.includes('no atiende en esa sede')) return 'El profesional no atiende en esa sede'
  if (e.code === '42501') return 'No tienes permiso para esto'
  // Los mensajes de giftcard de la base ya vienen escritos para el equipo (saldo, vencida, anulada).
  if (e.message && /giftcard/i.test(e.message)) return e.message
  return 'No se pudo guardar la cita. Intenta de nuevo.'
}
