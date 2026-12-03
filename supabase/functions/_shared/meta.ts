// Lógica pura de Meta (WhatsApp Cloud, Messenger, Instagram): firma del webhook, normalización y envío.
// Sin dependencias: corre en Deno (Edge Functions) y en Node (tests). Usa WebCrypto.

export type Channel = 'whatsapp' | 'instagram' | 'messenger'

export interface Inbound {
  channel: Channel
  from: string
  name: string | null
  id: string
  body: string
  sentAt: string
}

export const GRAPH = 'https://graph.facebook.com/v23.0'
const MAX_BODY = 4096
const LIMIT: Record<Channel, number> = { whatsapp: 4096, messenger: 2000, instagram: 1000 }

const PLACEHOLDER: Record<string, string> = {
  image: '[Imagen]', audio: '[Audio]', video: '[Video]', document: '[Documento]', file: '[Archivo]',
  sticker: '[Sticker]', location: '[Ubicación]', contacts: '[Contacto]', share: '[Publicación compartida]',
  story_mention: '[Mención en historia]', reaction: '[Reacción]',
}

const hexToBytes = (hex: string): Uint8Array | null => {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2) return null
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

/** Valida X-Hub-Signature-256 (HMAC-SHA256 del cuerpo crudo con el app secret), en tiempo constante. */
export async function verifySignature(raw: string, header: string | null, secret: string): Promise<boolean> {
  if (!secret || !header?.startsWith('sha256=')) return false
  const given = hexToBytes(header.slice(7))
  if (!given || given.length !== 32) return false
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const expected = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(raw)))
  let diff = 0
  for (let i = 0; i < 32; i++) diff |= expected[i] ^ given[i]
  return diff === 0
}

// deno-lint-ignore no-explicit-any
type Any = any
const arr = (v: unknown): Any[] => (Array.isArray(v) ? v : [])
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)
const clip = (s: string) => s.slice(0, MAX_BODY)

function whatsappBody(m: Any): string {
  if (m.type === 'text') return str(m.text?.body) ?? ''
  if (m.type === 'button') return str(m.button?.text) ?? '[Botón]'
  if (m.type === 'interactive') return str(m.interactive?.button_reply?.title) ?? str(m.interactive?.list_reply?.title) ?? '[Respuesta]'
  return PLACEHOLDER[m.type] ?? '[Mensaje no soportado]'
}

function socialBody(msg: Any): string {
  const text = str(msg.text)
  if (text) return text
  const type = arr(msg.attachments)[0]?.type
  return (type && PLACEHOLDER[type]) ?? '[Mensaje no soportado]'
}

/** Convierte el payload del webhook en mensajes entrantes; ignora status, echo, entregas y lo propio. */
export function normalize(payload: unknown): Inbound[] {
  const p = payload as Any
  if (!p || typeof p !== 'object') return []
  const out: Inbound[] = []

  if (p.object === 'whatsapp_business_account') {
    for (const entry of arr(p.entry)) {
      for (const change of arr(entry?.changes)) {
        const v = change?.value
        if (change?.field !== 'messages' || !v) continue
        const names = new Map<string, string>()
        for (const c of arr(v.contacts)) if (str(c?.wa_id) && str(c?.profile?.name)) names.set(c.wa_id, c.profile.name)
        for (const m of arr(v.messages)) {
          const from = str(m?.from), id = str(m?.id)
          if (!from || !id) continue
          const body = whatsappBody(m)
          if (!body) continue
          out.push({
            channel: 'whatsapp', from, name: names.get(from) ?? null, id, body: clip(body),
            sentAt: new Date(Number(m.timestamp) * 1000 || Date.now()).toISOString(),
          })
        }
      }
    }
    return out
  }

  if (p.object === 'page' || p.object === 'instagram') {
    const channel: Channel = p.object === 'page' ? 'messenger' : 'instagram'
    for (const entry of arr(p.entry)) {
      for (const ev of arr(entry?.messaging)) {
        const msg = ev?.message
        const from = str(ev?.sender?.id), id = str(msg?.mid)
        if (!msg || !from || !id || msg.is_echo || from === entry?.id) continue
        out.push({
          channel, from, name: null, id, body: clip(socialBody(msg)),
          sentAt: new Date(Number(ev.timestamp) || Date.now()).toISOString(),
        })
      }
    }
  }
  return out
}

/** Arma la llamada a Graph API para responder. El token va en el header Authorization, nunca en la URL. */
export function buildSend(channel: Channel, to: string, text: string, ids: { waPhoneNumberId: string }) {
  const t = text.trim()
  if (!t) throw new Error('Mensaje vacío')
  if (t.length > LIMIT[channel]) throw new Error(`Mensaje demasiado largo (máximo ${LIMIT[channel]} caracteres)`)
  if (channel === 'whatsapp') {
    return {
      url: `${GRAPH}/${encodeURIComponent(ids.waPhoneNumberId)}/messages`,
      body: { messaging_product: 'whatsapp', to, type: 'text', text: { body: t } },
    }
  }
  return {
    url: `${GRAPH}/me/messages`,
    body: { recipient: { id: to }, messaging_type: 'RESPONSE', message: { text: t } },
  }
}
