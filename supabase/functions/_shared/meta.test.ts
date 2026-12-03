// @vitest-environment node
import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { buildSend, normalize, verifySignature } from './meta'

const SECRET = 'app-secret-qa'
const sign = (body: string) => 'sha256=' + createHmac('sha256', SECRET).update(body).digest('hex')

describe('verifySignature', () => {
  const body = '{"object":"page"}'
  it('acepta la firma correcta', async () => {
    expect(await verifySignature(body, sign(body), SECRET)).toBe(true)
  })
  it('rechaza firma alterada, ausente, mal formada o sin secreto', async () => {
    expect(await verifySignature(body + ' ', sign(body), SECRET)).toBe(false)
    expect(await verifySignature(body, null, SECRET)).toBe(false)
    expect(await verifySignature(body, 'sha1=abc', SECRET)).toBe(false)
    expect(await verifySignature(body, 'sha256=zz', SECRET)).toBe(false)
    expect(await verifySignature(body, sign(body), '')).toBe(false)
  })
})

describe('normalize', () => {
  it('WhatsApp: texto con nombre del contacto; los status se ignoran', () => {
    const payload = {
      object: 'whatsapp_business_account',
      entry: [{
        id: 'waba',
        changes: [{
          field: 'messages',
          value: {
            messaging_product: 'whatsapp',
            metadata: { phone_number_id: 'pn1' },
            contacts: [{ profile: { name: 'Ana QA' }, wa_id: '56911111111' }],
            messages: [
              { from: '56911111111', id: 'wamid.A', timestamp: '1764756000', type: 'text', text: { body: 'Hola' } },
              { from: '56911111111', id: 'wamid.B', timestamp: '1764756060', type: 'image', image: { id: 'm1' } },
            ],
          },
        }, {
          field: 'messages',
          value: { messaging_product: 'whatsapp', statuses: [{ id: 'wamid.X', status: 'read' }] },
        }],
      }],
    }
    expect(normalize(payload)).toEqual([
      { channel: 'whatsapp', from: '56911111111', name: 'Ana QA', id: 'wamid.A', body: 'Hola', sentAt: '2025-12-03T10:00:00.000Z' },
      { channel: 'whatsapp', from: '56911111111', name: 'Ana QA', id: 'wamid.B', body: '[Imagen]', sentAt: '2025-12-03T10:01:00.000Z' },
    ])
  })

  it('Messenger: texto; los echo y los propios se ignoran', () => {
    const payload = {
      object: 'page',
      entry: [{
        id: 'PAGE',
        messaging: [
          { sender: { id: 'psid1' }, recipient: { id: 'PAGE' }, timestamp: 1764756000000, message: { mid: 'm.1', text: 'Precio?' } },
          { sender: { id: 'PAGE' }, recipient: { id: 'psid1' }, timestamp: 1764756001000, message: { mid: 'm.2', text: 'eco', is_echo: true } },
          { sender: { id: 'psid1' }, recipient: { id: 'PAGE' }, timestamp: 1764756002000, delivery: { mids: ['m.2'] } },
        ],
      }],
    }
    expect(normalize(payload)).toEqual([
      { channel: 'messenger', from: 'psid1', name: null, id: 'm.1', body: 'Precio?', sentAt: '2025-12-03T10:00:00.000Z' },
    ])
  })

  it('Instagram: texto y adjuntos; lo enviado por la cuenta se ignora', () => {
    const payload = {
      object: 'instagram',
      entry: [{
        id: 'IGACC',
        messaging: [
          { sender: { id: 'igsid1' }, recipient: { id: 'IGACC' }, timestamp: 1764756000000, message: { mid: 'ig.1', text: 'Hola!' } },
          { sender: { id: 'igsid1' }, recipient: { id: 'IGACC' }, timestamp: 1764756000000, message: { mid: 'ig.2', attachments: [{ type: 'audio' }] } },
          { sender: { id: 'IGACC' }, recipient: { id: 'igsid1' }, timestamp: 1764756000000, message: { mid: 'ig.3', text: 'propio' } },
        ],
      }],
    }
    expect(normalize(payload).map((m) => [m.channel, m.id, m.body])).toEqual([
      ['instagram', 'ig.1', 'Hola!'],
      ['instagram', 'ig.2', '[Audio]'],
    ])
  })

  it('payload desconocido o roto → nada', () => {
    expect(normalize({ object: 'otro' })).toEqual([])
    expect(normalize(null)).toEqual([])
    expect(normalize({ object: 'page', entry: 'x' })).toEqual([])
  })

  it('recorta cuerpos enormes a 4096', () => {
    const payload = {
      object: 'page',
      entry: [{ id: 'P', messaging: [{ sender: { id: 'u' }, timestamp: 1, message: { mid: 'm', text: 'x'.repeat(5000) } }] }],
    }
    expect(normalize(payload)[0].body).toHaveLength(4096)
  })
})

describe('buildSend', () => {
  it('WhatsApp va al phone number id', () => {
    expect(buildSend('whatsapp', '56911111111', 'Hola', { waPhoneNumberId: 'pn1' })).toEqual({
      url: 'https://graph.facebook.com/v23.0/pn1/messages',
      body: { messaging_product: 'whatsapp', to: '56911111111', type: 'text', text: { body: 'Hola' } },
    })
  })
  it('Messenger e Instagram van a /me/messages como respuesta', () => {
    for (const ch of ['messenger', 'instagram'] as const) {
      expect(buildSend(ch, 'id1', 'Hola', { waPhoneNumberId: 'pn1' })).toEqual({
        url: 'https://graph.facebook.com/v23.0/me/messages',
        body: { recipient: { id: 'id1' }, messaging_type: 'RESPONSE', message: { text: 'Hola' } },
      })
    }
  })
  it('rechaza texto vacío o más largo que el límite del canal', () => {
    expect(() => buildSend('whatsapp', 'x', '  ', { waPhoneNumberId: 'pn1' })).toThrow(/vacío/)
    expect(() => buildSend('messenger', 'x', 'x'.repeat(2001), { waPhoneNumberId: 'pn1' })).toThrow(/largo/)
    expect(() => buildSend('whatsapp', 'x', 'x'.repeat(4097), { waPhoneNumberId: 'pn1' })).toThrow(/largo/)
  })
})
