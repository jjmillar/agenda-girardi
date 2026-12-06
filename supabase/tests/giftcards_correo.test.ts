// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, santiago: string

const one = async <T>(p: Promise<T[]>) => (await p)[0]

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  santiago = (await one(db.admin.query<{ id: string }>(`select id from public.sedes where name = 'Santiago'`))).id
})
afterAll(() => db.close())

const sell = (buyerEmail: string | null, recipientEmail: string | null, send = true) => one(db.as(admin).query<{ id: string; code: string }>(
  `select id, code from public.sell_gift_card(30000, null, 'Ana QA', null, $1, 'Bea QA', $2, 'Con cariño', $3, 'efectivo', $4)`,
  [buyerEmail, recipientEmail, santiago, send]))
type Claim = { claim: Record<string, unknown> | null }
const claim = (who: string, card: string, resend = false) =>
  one(db.as(who).query<Claim>(`select public.claim_gift_card_email($1, $2) as claim`, [card, resend])).then((r) => r.claim)

describe('S6 envío de la giftcard: una vez, solo equipo, solo con correo', () => {
  it('entrega los datos para el correo a la destinataria y marca el envío una sola vez', async () => {
    const c = await sell('ana@example.com', 'bea@example.com')
    const data = await claim(admin, c.id)
    expect(data).toMatchObject({ to: 'bea@example.com', code: c.code, amount: 30000, buyer_name: 'Ana QA', recipient_name: 'Bea QA', message: 'Con cariño' })
    expect(typeof data?.expires_on).toBe('string')
    expect(await claim(admin, c.id)).toBeNull()
  })

  it('sin correo de destinataria va a quien compra; sin ningún correo o sin pedir envío, no hay correo', async () => {
    expect((await claim(admin, (await sell('ana@example.com', null)).id))?.to).toBe('ana@example.com')
    expect(await claim(admin, (await sell(null, null)).id)).toBeNull()
    expect(await claim(admin, (await sell('ana@example.com', null, false)).id)).toBeNull()
  })

  it('reenviar es solo del CEO; una anulada no se envía', async () => {
    const c = await sell('ana@example.com', null)
    await claim(admin, c.id)
    await expect(claim(admin, c.id, true)).rejects.toThrow(/no autorizado/)
    expect((await claim(ceo, c.id, true))?.to).toBe('ana@example.com')
    const v = await sell('ana@example.com', null)
    await db.as(ceo).query(`select public.void_gift_card($1, 'error')`, [v.id])
    expect(await claim(ceo, v.id, true)).toBeNull()
  })

  it('anon no pide correos; liberar la marca es solo del servidor', async () => {
    const c = await sell('ana@example.com', null)
    await expect(db.anon().query(`select public.claim_gift_card_email($1, false)`, [c.id])).rejects.toThrow(/permission denied/)
    await claim(admin, c.id)
    await expect(db.as(ceo).query(`select public.release_gift_card_email($1, null)`, [c.id])).rejects.toThrow(/permission denied/)
    await db.service().query(`select public.release_gift_card_email($1, null)`, [c.id])
    expect((await claim(admin, c.id))?.to).toBe('ana@example.com')
  })
})
