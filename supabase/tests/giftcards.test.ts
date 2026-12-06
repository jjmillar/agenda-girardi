// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, owner: string
let santiago: string, client: string

const one = async <T>(p: Promise<T[]>) => (await p)[0]

type Card = { id: string; code: string; amount: number; balance: number; buyer_name: string; buyer_email: string | null
  sold_on: string; expires_on: string; created_by: string; voided_at: string | null }

const SELL = `select id, code, amount, balance, buyer_name, buyer_email, sold_on::text, expires_on::text, created_by, voided_at
  from public.sell_gift_card($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`
const sell = (who: string, amount: number, extra: { client?: string | null; name?: string | null; method?: string } = {}) =>
  one(db.as(who).query<Card>(SELL, [amount, extra.client ?? null, extra.name === undefined ? 'Ana QA' : extra.name, '+56911111111',
    'ana@example.com', 'Bea QA', 'bea@example.com', 'Feliz cumpleaños', santiago, extra.method ?? 'transferencia', true]))

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  owner = await db.addStaff('owner')
  santiago = (await one(db.admin.query<{ id: string }>(`select id from public.sedes where name = 'Santiago'`))).id
  client = (await one(db.as(owner).query<{ id: string }>(
    `insert into public.clients (first_names, last_name_p, phone, email) values ('Carla', 'QA', '+56922222222', 'carla@example.com') returning id`))).id
})
afterAll(() => db.close())

describe('S1–S4 venta de giftcards', () => {
  it('cualquiera del equipo vende: código GG-XXXX-XXXX, saldo = monto, vence en 12 meses y queda quién vendió', async () => {
    const c = await sell(admin, 50000)
    expect(c.code).toMatch(/^GG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
    expect(c).toMatchObject({ amount: 50000, balance: 50000, created_by: admin, voided_at: null })
    const [y, m, d] = c.sold_on.split('-').map(Number)
    expect(c.expires_on).toBe(new Date(Date.UTC(y + 1, m - 1, d)).toISOString().slice(0, 10))
    const moves = await db.as(owner).query<{ kind: string; amount: number; created_by: string }>(
      `select kind, amount, created_by from public.gift_card_movements where gift_card_id = $1`, [c.id])
    expect(moves).toEqual([{ kind: 'venta', amount: 50000, created_by: admin }])
  })

  it('S4: la venta suma un ingreso «Giftcards» en Contabilidad, con sede, fecha y medio de pago', async () => {
    const c = await sell(owner, 30000, { method: 'debito' })
    const rows = await db.as(owner).query(
      `select kind, amount, category, source, method, sede_id, occurred_on::text as occurred_on from public.accounting_entries where gift_card_id = $1`, [c.id])
    expect(rows).toEqual([{ kind: 'ingreso', amount: 30000, category: 'Giftcards', source: 'giftcard', method: 'debito', sede_id: santiago, occurred_on: c.sold_on }])
    const [e] = await db.as(ceo).query<{ id: string }>(`select id from public.accounting_entries where gift_card_id = $1`, [c.id])
    await expect(db.as(ceo).query(`select public.void_accounting_entry($1, 'x')`, [e.id])).rejects.toThrow(/se anula desde la giftcard/)
  })

  it('con un cliente y sin nombre, toma nombre, teléfono y correo de su ficha', async () => {
    const c = await sell(admin, 20000, { client, name: null })
    expect(c).toMatchObject({ buyer_name: 'Carla QA', buyer_email: 'ana@example.com' })
    const [x] = await db.as(admin).query<{ buyer_email: string }>(
      `select buyer_email from public.sell_gift_card(20000, $1, null, null, null, null, null, null, $2, 'efectivo', false)`, [client, santiago])
    expect(x.buyer_email).toBe('carla@example.com')
  })

  it('rechaza montos fuera de $5.000–$2.000.000, medios inválidos y venta sin nombre', async () => {
    await expect(sell(admin, 4999)).rejects.toThrow(/entre \$5\.000 y \$2\.000\.000/)
    await expect(sell(admin, 2000001)).rejects.toThrow(/entre \$5\.000 y \$2\.000\.000/)
    await expect(sell(admin, 10000, { method: 'giftcard' })).rejects.toThrow(/medio de pago/i)
    await expect(sell(admin, 10000, { name: '  ' })).rejects.toThrow(/quién compra/)
  })

  it('nadie escribe directo: ni anon lee, ni el equipo inserta, cambia el saldo o borra', async () => {
    const c = await sell(admin, 15000)
    await expect(db.anon().query('select * from public.gift_cards')).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`update public.gift_cards set balance = 999999 where id = $1`, [c.id])).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`delete from public.gift_cards where id = $1`, [c.id])).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`insert into public.gift_card_movements (gift_card_id, kind, amount) values ($1, 'canje', 1)`, [c.id])).rejects.toThrow(/permission denied/)
    await expect(db.as(admin).query(`insert into public.gift_cards (code, amount, balance, buyer_name, expires_on, payment_method)
      values ('GG-AAAA-AAAA', 5000, 5000, 'X', current_date, 'efectivo')`)).rejects.toThrow(/permission denied/)
    await expect(db.anon().query(SELL, [10000, null, 'X', null, null, null, null, null, santiago, 'efectivo', false])).rejects.toThrow(/permission denied/)
  })
})

describe('S7 anular y extender: solo el CEO', () => {
  it('admin y owner no anulan ni extienden; el CEO sin MFA tampoco', async () => {
    const c = await sell(admin, 25000)
    for (const who of [admin, owner]) {
      await expect(db.as(who).query(`select public.void_gift_card($1, 'error')`, [c.id])).rejects.toThrow(/no autorizado/)
      await expect(db.as(who).query(`select public.extend_gift_card($1, current_date + 500, 'pedido')`, [c.id])).rejects.toThrow(/no autorizado/)
    }
    await expect(db.as(ceo, 'aal1').query(`select public.void_gift_card($1, 'error')`, [c.id])).rejects.toThrow(/no autorizado/)
  })

  it('el CEO extiende con motivo a una fecha posterior; queda en el historial', async () => {
    const c = await sell(admin, 25000)
    await expect(db.as(ceo).query(`select public.extend_gift_card($1, $2::date, 'pedido')`, [c.id, c.expires_on])).rejects.toThrow(/posterior/)
    await expect(db.as(ceo).query(`select public.extend_gift_card($1, $2::date + 30, ' ')`, [c.id, c.expires_on])).rejects.toThrow(/motivo/)
    await db.as(ceo).query(`select public.extend_gift_card($1, $2::date + 30, 'Viajó al extranjero')`, [c.id, c.expires_on])
    const [r] = await db.as(admin).query<{ expires_on: string }>(`select (expires_on - $2::date) as expires_on from public.gift_cards where id = $1`, [c.id, c.expires_on])
    expect(Number(r.expires_on)).toBe(30)
    const [m] = await db.as(admin).query<{ kind: string; note: string; created_by: string }>(
      `select kind, note, created_by from public.gift_card_movements where gift_card_id = $1 and kind = 'extension'`, [c.id])
    expect(m).toMatchObject({ kind: 'extension', created_by: ceo })
    expect(m.note).toContain('Viajó al extranjero')
  })

  it('el CEO anula con motivo: saldo 0, ingreso anulado y movimiento en el historial; no se anula dos veces', async () => {
    const c = await sell(admin, 40000)
    await expect(db.as(ceo).query(`select public.void_gift_card($1, '')`, [c.id])).rejects.toThrow(/motivo/)
    await db.as(ceo).query(`select public.void_gift_card($1, 'Se vendió por error')`, [c.id])
    const [g] = await db.as(admin).query<{ balance: number; voided_by: string; void_reason: string }>(
      `select balance, voided_by, void_reason from public.gift_cards where id = $1`, [c.id])
    expect(g).toEqual({ balance: 0, voided_by: ceo, void_reason: 'Se vendió por error' })
    const [e] = await db.as(owner).query<{ voided: boolean }>(`select voided_at is not null as voided from public.accounting_entries where gift_card_id = $1`, [c.id])
    expect(e.voided).toBe(true)
    const kinds = await db.as(admin).query<{ kind: string }>(`select kind from public.gift_card_movements where gift_card_id = $1 order by created_at, kind`, [c.id])
    expect(kinds.map((k) => k.kind).sort()).toEqual(['anulacion', 'venta'])
    await expect(db.as(ceo).query(`select public.void_gift_card($1, 'otra vez')`, [c.id])).rejects.toThrow(/ya está anulada/)
  })
})
