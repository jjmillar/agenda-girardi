// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, nicole: string

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  nicole = await db.addStaff('nicole')
})
afterAll(() => db.close())

const ingest = (msgId: string, body: string, at: string, channel = 'whatsapp', from = '56911111111') =>
  db.service().query<{ id: string }>(
    `select public.inbox_ingest($1, $2, 'Contacto QA', $3, $4, $5::timestamptz) as id`,
    [channel, from, msgId, body, at])

describe('T5 inbox', () => {
  it('anon no accede a nada del inbox', async () => {
    for (const t of ['conversations', 'messages', 'meta_connection']) {
      await expect(db.anon().query(`select * from public.${t}`)).rejects.toThrow(/permission denied/)
    }
  })

  it('el webhook (service role) ingesta de forma idempotente y actualiza la conversación', async () => {
    await ingest('wamid.1', 'Hola, quiero hora', '2026-12-03T10:00:00Z')
    await ingest('wamid.1', 'Hola, quiero hora', '2026-12-03T10:00:00Z')
    await ingest('wamid.2', '¿Tienen el jueves?', '2026-12-03T10:05:00Z')
    await ingest('ig.1', 'Precio del peeling?', '2026-12-03T09:00:00Z', 'instagram', 'igsid-1')

    const convs = await db.as(nicole).query<{ channel: string; unread_count: number; last_message_preview: string }>(
      'select channel, unread_count, last_message_preview from public.conversations order by last_message_at desc')
    expect(convs).toEqual([
      { channel: 'whatsapp', unread_count: 2, last_message_preview: '¿Tienen el jueves?' },
      { channel: 'instagram', unread_count: 1, last_message_preview: 'Precio del peeling?' },
    ])
    expect(await db.as(nicole).query('select * from public.messages')).toHaveLength(3)
  })

  it('el staff no ingesta ni escribe mensajes directo', async () => {
    await expect(db.as(ceo).query(`select public.inbox_ingest('whatsapp', 'x', 'x', 'm', 'b', now())`)).rejects.toThrow(/permission denied/)
    const [c] = await db.admin.query<{ id: string }>('select id from public.conversations limit 1')
    await expect(
      db.as(ceo).query(`insert into public.messages (conversation_id, direction, body) values ($1, 'out', 'x')`, [c.id]),
    ).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`update public.conversations set unread_count = 0`)).rejects.toThrow(/permission denied/)
  })

  it('canales y largos validados', async () => {
    await expect(ingest('t.1', 'x', '2026-12-03T10:00:00Z', 'telegram')).rejects.toThrow(/check/)
    await expect(ingest('t.2', 'x'.repeat(4097), '2026-12-03T10:00:00Z')).rejects.toThrow(/check/)
  })

  it('el staff marca leído y vincula a un cliente con RPC', async () => {
    const [c] = await db.admin.query<{ id: string }>(`select id from public.conversations where channel = 'whatsapp'`)
    const [cl] = await db.as(nicole).query<{ id: string }>(`insert into public.clients (first_names) values ('Contacto QA') returning id`)
    await db.as(nicole).query('select public.mark_conversation_read($1)', [c.id])
    await db.as(nicole).query('select public.link_conversation_client($1, $2)', [c.id, cl.id])
    const [after] = await db.admin.query<{ unread_count: number; client_id: string }>(
      'select unread_count, client_id from public.conversations where id = $1', [c.id])
    expect(after).toEqual({ unread_count: 0, client_id: cl.id })
    await db.as(nicole, 'aal1').query('select public.mark_conversation_read($1)', [c.id])
    await expect(db.as(ceo, 'aal1').query('select public.mark_conversation_read($1)', [c.id])).rejects.toThrow(/no autorizado/)
  })

  it('la conexión con Meta solo la ve y edita el CEO (sin tokens)', async () => {
    expect(await db.as(admin).query('select * from public.meta_connection')).toHaveLength(0)
    expect(await db.as(nicole).query('select * from public.meta_connection')).toHaveLength(0)
    await db.as(ceo).query(`update public.meta_connection set whatsapp_connected = true`)
    const [m] = await db.as(ceo).query<Record<string, unknown>>('select * from public.meta_connection')
    expect(m.whatsapp_connected).toBe(true)
    expect(Object.keys(m).some((k) => /token|secret/i.test(k))).toBe(false)
    await db.as(admin).query(`update public.meta_connection set instagram_connected = true`)
    expect((await db.admin.query<{ i: boolean }>('select instagram_connected as i from public.meta_connection'))[0].i).toBe(false)
  })

  it('conversaciones y mensajes publican en tiempo real', async () => {
    const rows = await db.admin.query<{ tablename: string }>(
      `select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename`)
    expect(rows.map((r) => r.tablename)).toEqual(['conversations', 'messages'])
  })
})
