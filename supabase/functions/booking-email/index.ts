// C4 · Envía al cliente la confirmación de su hora con las políticas de reserva (Resend).
// Quién puede, si corresponde y qué datos van lo decide la base (claim_booking_email) con la sesión de quien
// agenda: una vez por cita, solo equipo, solo clientes con correo y solo si el envío está activado.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, json } from '../_shared/cors.ts'
import { renderBookingEmail, type BookingEmailData } from './template.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Método no permitido' })

  let input: { appointment_id?: unknown }
  try { input = await req.json() } catch { return json(req, 400, { error: 'Solicitud inválida' }) }
  const appt = typeof input.appointment_id === 'string' && UUID.test(input.appointment_id) ? input.appointment_id : null
  if (!appt) return json(req, 400, { error: 'Cita inválida' })

  const url = Deno.env.get('SUPABASE_URL')!
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data, error } = await user.rpc('claim_booking_email', { p_appt: appt })
  if (error) return json(req, error.code === '42501' ? 403 : 500, { error: error.code === '42501' ? 'No autorizado' : 'No se pudo preparar el correo' })
  if (!data) return json(req, 200, { sent: false })

  const key = Deno.env.get('RESEND_SEND_KEY')
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const release = () => admin.rpc('release_booking_email', { p_appt: appt })
  if (!key) { await release(); return json(req, 503, { error: 'Correo no configurado' }) }

  const mail = renderBookingEmail(data as BookingEmailData)
  const replyTo = Deno.env.get('BOOKING_REPLY_TO')
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `booking-${appt}` },
    body: JSON.stringify({
      from: Deno.env.get('BOOKING_FROM') ?? 'Girardi Clínica <agenda@esteticagirardi.com>',
      to: [(data as BookingEmailData).to], subject: mail.subject, html: mail.html, text: mail.text,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  }).catch(() => null)
  if (!res || !res.ok) { await release(); return json(req, 502, { error: 'No se pudo enviar el correo' }) }
  return json(req, 200, { sent: true })
})
