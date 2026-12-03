// Webhook de Meta (WhatsApp Cloud, Messenger, Instagram). Deploy con --no-verify-jwt: Meta no manda JWT;
// la autenticidad la da la firma X-Hub-Signature-256 con el app secret.
// Secretos: META_APP_SECRET, META_VERIFY_TOKEN (+ SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY, que inyecta Supabase).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { normalize, verifySignature } from '../_shared/meta.ts'

const MAX_BYTES = 1_000_000

Deno.serve(async (req) => {
  const url = new URL(req.url)

  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' &&
      url.searchParams.get('hub.verify_token') === Deno.env.get('META_VERIFY_TOKEN') &&
      !!Deno.env.get('META_VERIFY_TOKEN')
    return ok ? new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 }) : new Response('forbidden', { status: 403 })
  }
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })

  const raw = await req.text()
  if (raw.length > MAX_BYTES) return new Response('too large', { status: 413 })
  if (!(await verifySignature(raw, req.headers.get('x-hub-signature-256'), Deno.env.get('META_APP_SECRET') ?? ''))) {
    return new Response('invalid signature', { status: 401 })
  }

  let payload: unknown
  try { payload = JSON.parse(raw) } catch { return new Response('bad json', { status: 400 }) }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })
  const seen = new Set<string>()
  for (const m of normalize(payload)) {
    const { error } = await db.rpc('inbox_ingest', {
      p_channel: m.channel, p_from: m.from, p_name: m.name, p_msg_id: m.id, p_body: m.body, p_sent_at: m.sentAt,
    })
    if (error) console.error('inbox_ingest', m.channel, error.code)
    else seen.add(m.channel)
  }
  for (const ch of seen) {
    await db.from('meta_connection').update({ [`${ch}_connected`]: true, updated_at: new Date().toISOString() }).eq('id', 1)
  }
  // Siempre 200 si la firma es válida: Meta reintenta los no-200 y la ingesta ya es idempotente.
  return new Response('ok', { status: 200 })
})
