// Responder desde el inbox. Exige un staff con MFA (aal2): se valida con is_staff() usando el JWT del usuario.
// Secretos: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, META_PAGE_TOKEN (Messenger e Instagram vía la página).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { buildSend, type Channel } from '../_shared/meta.ts'
import { corsHeaders, json } from '../_shared/cors.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function friendly(channel: Channel, err: { code?: number; message?: string } | undefined): string {
  if (channel === 'whatsapp' && err?.code === 131047) {
    return 'Pasaron más de 24 horas desde el último mensaje del cliente: WhatsApp solo permite responder con plantillas aprobadas.'
  }
  if (err?.code === 10 || err?.code === 551) return 'Meta no permite responder a esta conversación (fuera de la ventana de 24 horas o sin permiso).'
  return 'Meta rechazó el mensaje. Revisa la conexión con Meta en Ajustes.'
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, 405, { error: 'Método no permitido' })

  const url = Deno.env.get('SUPABASE_URL')!
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: staff } = await user.rpc('is_staff')
  const { data: who } = await user.auth.getUser()
  if (staff !== true || !who.user) return json(req, 403, { error: 'No autorizado' })

  let input: { conversation_id?: unknown; text?: unknown }
  try { input = await req.json() } catch { return json(req, 400, { error: 'Solicitud inválida' }) }
  if (typeof input.conversation_id !== 'string' || !UUID.test(input.conversation_id) || typeof input.text !== 'string') {
    return json(req, 400, { error: 'Solicitud inválida' })
  }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: conv } = await admin.from('conversations').select('channel, external_id').eq('id', input.conversation_id).single()
  if (!conv) return json(req, 404, { error: 'Conversación no encontrada' })
  const channel = conv.channel as Channel

  let call
  try {
    call = buildSend(channel, conv.external_id, input.text, { waPhoneNumberId: Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') ?? '' })
  } catch (e) {
    return json(req, 400, { error: (e as Error).message })
  }
  const token = channel === 'whatsapp' ? Deno.env.get('WHATSAPP_TOKEN') : Deno.env.get('META_PAGE_TOKEN')
  if (!token) return json(req, 503, { error: 'Falta conectar este canal de Meta' })

  const res = await fetch(call.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(call.body),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) {
    console.error('graph send', channel, out?.error?.code)
    return json(req, 502, { error: friendly(channel, out?.error) })
  }

  const externalId: string | null = out?.messages?.[0]?.id ?? out?.message_id ?? null
  const { error } = await admin.from('messages').insert({
    conversation_id: input.conversation_id, direction: 'out', body: input.text.trim(),
    external_id: externalId, status: 'sent', sent_by: who.user.id,
  })
  if (error) console.error('insert out', error.code)
  return json(req, 200, { ok: true })
})
