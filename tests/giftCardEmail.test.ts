import { describe, expect, it } from 'vitest'
import { renderGiftCardEmail } from '../supabase/functions/gift-card-email/template.ts'

const DATA = {
  to: 'bea@example.com', code: 'GG-ABCD-2345', amount: 50000, expires_on: '2027-12-06',
  buyer_name: 'Ana Pérez', recipient_name: 'Bea', message: 'Feliz cumpleaños <3',
  policies: 'Reservas\nLas reservas deben realizarse con un mínimo de 4 horas de anticipación.',
}

describe('S6 correo de la giftcard', () => {
  it('a quien la recibe: asunto con quien la regala, código, monto, vencimiento y mensaje', () => {
    const m = renderGiftCardEmail(DATA)
    expect(m.subject).toBe('Ana Pérez te regaló una giftcard de Girardi Clínica')
    for (const s of ['Hola Bea', 'GG-ABCD-2345', '$50.000', '6 de diciembre de 2027', 'Feliz cumpleaños', 'Las reservas deben realizarse']) {
      expect(m.html).toContain(s.replace('<', '&lt;'))
      expect(m.text).toContain(s)
    }
    expect(m.html).toContain('Feliz cumpleaños &lt;3')
    expect(m.html).not.toContain('<3')
  })

  it('sin destinataria va a quien compra, sin mensaje ni políticas, y explica cómo usarla', () => {
    const m = renderGiftCardEmail({ ...DATA, recipient_name: null, message: null, policies: null })
    expect(m.subject).toBe('Tu giftcard de Girardi Clínica por $50.000')
    expect(m.html).toContain('Hola Ana Pérez')
    expect(m.html).not.toContain('Políticas de reserva')
    expect(m.text).toMatch(/Agenda tu hora/)
    expect(m.text).toMatch(/una o varias citas/)
  })

  it('escapa todo lo que viene de la base', () => {
    const m = renderGiftCardEmail({ ...DATA, recipient_name: '<script>x</script>', buyer_name: '"><img src=x>' })
    expect(m.html).not.toMatch(/<script>|<img src=x>/)
  })
})
