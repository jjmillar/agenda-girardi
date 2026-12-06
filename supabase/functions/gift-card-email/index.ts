// S6 · Envía la giftcard por correo (Resend) a quien la recibe, o a quien la compra.
// Quién puede, si corresponde y qué datos van lo decide la base (claim_gift_card_email) con la sesión de quien
// vende: una vez por giftcard, solo equipo; reenviar solo el CEO.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, json } from '../_shared/cors.ts'
import { renderGiftCardEmail, type GiftCardEmailData } from './template.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Método no permitido' })

  let input: { gift_card_id?: unknown; resend?: unknown }
  try { input = await req.json() } catch { return json(req, 400, { error: 'Solicitud inválida' }) }
  const card = typeof input.gift_card_id === 'string' && UUID.test(input.gift_card_id) ? input.gift_card_id : null
  if (!card) return json(req, 400, { error: 'Giftcard inválida' })
  const resend = input.resend === true

  const url = Deno.env.get('SUPABASE_URL')!
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  // Marca previa, para restaurarla si el envío falla (en un reenvío no se pierde la fecha del primero).
  const { data: prev } = await admin.from('gift_cards').select('email_sent_at').eq('id', card).maybeSingle()

  const { data, error } = await user.rpc('claim_gift_card_email', { p_card: card, p_resend: resend })
  if (error) return json(req, error.code === '42501' ? 403 : 500, { error: error.code === '42501' ? 'No autorizado' : 'No se pudo preparar el correo' })
  if (!data) return json(req, 200, { sent: false })

  const release = () => admin.rpc('release_gift_card_email', { p_card: card, p_prev: prev?.email_sent_at ?? null })
  const key = Deno.env.get('RESEND_SEND_KEY')
  if (!key) { await release(); return json(req, 503, { error: 'Correo no configurado' }) }

  const d = data as GiftCardEmailData
  const mail = renderGiftCardEmail(d)
  const replyTo = Deno.env.get('BOOKING_REPLY_TO')
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `giftcard-${card}-${resend ? Date.now() : 'first'}` },
    body: JSON.stringify({
      from: Deno.env.get('BOOKING_FROM') ?? 'Girardi Clínica <agenda@esteticagirardi.com>',
      to: [d.to], subject: mail.subject, html: mail.html, text: mail.text,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  }).catch(() => null)
  if (!res || !res.ok) { await release(); return json(req, 502, { error: 'No se pudo enviar el correo' }) }
  return json(req, 200, { sent: true, to: d.to })
})
