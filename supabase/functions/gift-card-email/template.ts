// S6 · Correo de la giftcard para quien la recibe (o quien la compra). Módulo puro (sin APIs de Deno) para probarlo.
export interface GiftCardEmailData {
  to: string
  code: string
  amount: number
  expires_on: string // YYYY-MM-DD
  buyer_name: string
  recipient_name: string | null
  message: string | null
  policies: string | null
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const clpText = (n: number) => '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
export const longDateText = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} de ${MONTHS[m - 1]} de ${y}`
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const BRAND = '#2c56a3'
const MUTED = '#526182'
const LINE = '#d3e0f2'
const HOW = 'Agenda tu hora con Girardi Clínica y presenta este código al pagar: el monto se descuenta en una o varias citas, en cualquier servicio, hasta agotar el saldo.'

function blocks(policies: string) {
  return policies.replace(/\r\n/g, '\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean)
    return lines.length > 1 ? { title: lines[0], body: lines.slice(1).join('\n') } : { title: null, body: lines[0] }
  })
}

export function renderGiftCardEmail(d: GiftCardEmailData) {
  const gift = !!d.recipient_name
  const hello = gift ? d.recipient_name! : d.buyer_name
  const amount = clpText(d.amount)
  const until = longDateText(d.expires_on)
  const subject = gift ? `${d.buyer_name} te regaló una giftcard de Girardi Clínica` : `Tu giftcard de Girardi Clínica por ${amount}`
  const lead = gift ? `${d.buyer_name} te regaló una giftcard para tratamientos en Girardi Clínica.` : 'Esta es tu giftcard para tratamientos en Girardi Clínica.'
  const pol = d.policies?.trim() ? blocks(d.policies) : []

  const msgHtml = d.message ? `<div style="font-size:16px;line-height:24px;font-style:italic;padding:4px 0 16px">“${esc(d.message).replace(/\n/g, '<br>')}”</div>` : ''
  const polHtml = pol.length === 0 ? '' : `
        <tr><td style="padding:8px 32px 24px">
          <div style="font-size:17px;font-weight:700;padding:16px 0 8px;border-top:1px solid ${LINE}">Políticas de reserva</div>
          ${pol.map((b) => `<p style="margin:0 0 12px;font-size:14px;line-height:21px;color:#15233f">${b.title ? `<strong style="display:block;font-size:15px">${esc(b.title)}</strong>` : ''}${esc(b.body).replace(/\n/g, '<br>')}</p>`).join('')}
        </td></tr>`

  const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f7fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#15233f">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7fc">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid ${LINE};border-radius:20px">
        <tr><td style="padding:32px 32px 8px">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td><img src="https://agenda.esteticagirardi.com/icons/icon-192.png" width="40" height="40" alt="" style="display:block;border-radius:10px"></td>
            <td style="padding-left:12px;font-size:17px;font-weight:700;color:${BRAND}">Girardi Clínica</td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:16px 32px 8px">
          <div style="font-size:24px;line-height:30px;font-weight:700;padding-bottom:8px">Hola ${esc(hello)}</div>
          <div style="font-size:16px;line-height:24px;padding-bottom:12px">${esc(lead)}</div>
          ${msgHtml}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND};border-radius:16px;color:#ffffff">
            <tr><td style="padding:24px">
              <div style="font-size:14px;opacity:.85">Giftcard</div>
              <div style="font-size:34px;line-height:42px;font-weight:700">${amount}</div>
              <div style="font-size:14px;opacity:.85;padding-top:12px">Código</div>
              <div style="font-size:24px;line-height:30px;font-weight:700;letter-spacing:2px;font-family:'SFMono-Regular',Consolas,monospace">${esc(d.code)}</div>
              <div style="font-size:14px;padding-top:12px">Válida hasta el ${until}</div>
            </td></tr>
          </table>
          <div style="font-size:15px;line-height:22px;padding:16px 0 8px">${HOW}</div>
        </td></tr>${polHtml}
        <tr><td style="padding:16px 32px 28px;border-top:1px solid ${LINE};font-size:13px;line-height:20px;color:${MUTED}">Para agendar o resolver dudas, responde este correo.</td></tr>
      </table>
      <p style="font-size:12px;color:${MUTED};margin:16px 0 0">Girardi Clínica · esteticagirardi.com</p>
    </td></tr>
  </table>
</body>
</html>`

  const text = [
    `Hola ${hello}`, '', lead,
    ...(d.message ? ['', `“${d.message}”`] : []),
    '', `Giftcard: ${amount}`, `Código: ${d.code}`, `Válida hasta el ${until}`, '', HOW,
    ...(pol.length ? ['', 'Políticas de reserva', '', ...pol.map((b) => (b.title ? `${b.title}\n${b.body}` : b.body)).join('\n\n').split('\n')] : []),
    '', 'Para agendar o resolver dudas, responde este correo.', 'Girardi Clínica',
  ].join('\n')

  return { subject, html, text }
}
