// C4 · Correo de confirmación de reserva para el cliente. Módulo puro (sin APIs de Deno) para poder probarlo.
export interface BookingEmailData {
  to: string
  first_name: string
  service: string | null
  duration_min: number | null
  professional: string | null
  sede: string | null
  address: string | null
  starts_at: string
  policies: string | null
}

const TZ = 'America/Santiago'
const DAY = new Intl.DateTimeFormat('es-CL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })
const HM = new Intl.DateTimeFormat('es-CL', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const BRAND = '#2c56a3'
const MUTED = '#526182'
const LINE = '#d3e0f2'

/** Bloques separados por línea en blanco; la primera línea de un bloque con varias es su título. */
function blocks(policies: string) {
  return policies.replace(/\r\n/g, '\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean)
    return lines.length > 1 ? { title: lines[0], body: lines.slice(1).join('\n') } : { title: null, body: lines[0] }
  })
}

export function renderBookingEmail(d: BookingEmailData) {
  const when = new Date(d.starts_at)
  const day = DAY.format(when)
  const time = HM.format(when)
  const subject = `Tu hora en Girardi Clínica: ${day.replace(",", "")}, ${time}`
  const facts: [string, string][] = [
    ['Servicio', d.service ?? ''],
    ['Día', day.charAt(0).toUpperCase() + day.slice(1)],
    ['Hora', `${time}${d.duration_min ? ` · ${d.duration_min} min` : ''}`],
    ['Profesional', d.professional ?? ''],
    ['Sede', [d.sede, d.address].filter(Boolean).join(' · ')],
  ].filter(([, v]) => v) as [string, string][]
  const pol = d.policies?.trim() ? blocks(d.policies) : []

  const factRows = facts.map(([k, v]) =>
    `<tr><td style="padding:6px 0;font-size:14px;color:${MUTED};width:110px;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;font-size:16px;line-height:22px;font-weight:600">${esc(v)}</td></tr>`).join('')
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
          <div style="font-size:24px;line-height:30px;font-weight:700;padding-bottom:8px">Hola ${esc(d.first_name)}, tu hora quedó agendada</div>
          <div style="font-size:16px;line-height:24px;padding-bottom:12px">Te esperamos. Estos son los datos de tu reserva:</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${factRows}</table>
        </td></tr>${polHtml}
        <tr><td style="padding:16px 32px 28px;border-top:1px solid ${LINE};font-size:13px;line-height:20px;color:${MUTED}">Si necesitas reagendar o cancelar, responde este correo.</td></tr>
      </table>
      <p style="font-size:12px;color:${MUTED};margin:16px 0 0">Girardi Clínica · esteticagirardi.com</p>
    </td></tr>
  </table>
</body>
</html>`

  const text = [
    `Hola ${d.first_name}, tu hora quedó agendada.`, '',
    ...facts.map(([k, v]) => `${k}: ${v}`),
    ...(pol.length ? ['', 'Políticas de reserva', '', ...pol.map((b) => (b.title ? `${b.title}\n${b.body}` : b.body)).join('\n\n').split('\n')] : []),
    '', 'Si necesitas reagendar o cancelar, responde este correo.', 'Girardi Clínica',
  ].join('\n')

  return { subject, html, text }
}
