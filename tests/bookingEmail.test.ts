import { describe, expect, it } from 'vitest'
import { renderBookingEmail } from '../supabase/functions/booking-email/template.ts'

const DATA = {
  to: 'ana@example.com', first_name: 'Ana', service: 'Peeling químico', duration_min: 60, professional: 'Dra. Paula Girardi',
  sede: 'Santiago', address: 'Av. Apoquindo 4500', starts_at: '2026-12-10T13:00:00+00:00',
  policies: 'Reservas\nLas reservas deben realizarse con un mínimo de 4 horas de anticipación.\n\nAbono de reserva\nSe solicita un abono de $10.000.',
}

describe('C4 plantilla del correo de reserva', () => {
  it('asunto y cuerpo con la fecha y hora de Chile', () => {
    const m = renderBookingEmail(DATA)
    expect(m.subject).toBe('Tu hora en Girardi Clínica: jueves 10 de diciembre, 10:00')
    for (const s of ['Hola Ana', 'Peeling químico', 'Dra. Paula Girardi', 'Santiago', 'Av. Apoquindo 4500', '10:00', '60 min']) {
      expect(m.html).toContain(s)
      expect(m.text).toContain(s)
    }
  })

  it('las políticas van por bloques: la primera línea es el título', () => {
    const m = renderBookingEmail(DATA)
    expect(m.html).toContain('Políticas de reserva')
    expect(m.html).toMatch(/<strong[^>]*>Reservas<\/strong>/)
    expect(m.html).toMatch(/<strong[^>]*>Abono de reserva<\/strong>/)
    expect(m.text).toContain('Abono de reserva\nSe solicita un abono de $10.000.')
  })

  it('escapa todo lo que viene de la base', () => {
    const m = renderBookingEmail({ ...DATA, first_name: '<script>x</script>', policies: 'A & B\n<img src=x onerror=alert(1)>' })
    expect(m.html).not.toContain('<script>')
    expect(m.html).not.toContain('<img src=x')
    expect(m.html).toContain('&lt;script&gt;')
    expect(m.html).toContain('A &amp; B')
  })

  it('sin políticas ni dirección, no deja secciones vacías', () => {
    const m = renderBookingEmail({ ...DATA, policies: null, address: null })
    expect(m.html).not.toContain('Políticas de reserva')
    expect(m.html).not.toContain('null')
  })
})
