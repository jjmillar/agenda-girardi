// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, owner: string
let santiago: string, client: string, service: string, pro: string
let n = 0

const one = async <T>(p: Promise<T[]>) => (await p)[0]

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  owner = await db.addStaff('owner')
  santiago = (await one(db.admin.query<{ id: string }>(`select id from public.sedes where name = 'Santiago'`))).id
  client = (await one(db.as(owner).query<{ id: string }>(`insert into public.clients (first_names) values ('Cliente QA') returning id`))).id
  service = (await one(db.as(admin).query<{ id: string }>(
    `insert into public.services (name, duration_min, price) values ('Peeling', 60, 40000) returning id`))).id
  pro = (await one(db.as(admin).query<{ id: string }>(`insert into public.professionals (full_name) values ('Dra. QA') returning id`))).id
})
afterAll(() => db.close())

// Cada cita en una hora distinta, en el futuro cercano.
const book = () => {
  n += 1
  const start = new Date(Date.UTC(2027, 0, 4 + n, 13, 0)).toISOString()
  return one(db.as(admin).query<{ id: string }>(
    `insert into public.appointments (client_id, service_id, professional_id, sede_id, starts_at)
     values ($1, $2, $3, $4, $5) returning id`, [client, service, pro, santiago, start])).then((r) => r.id)
}
const sell = (amount: number) => one(db.as(admin).query<{ id: string; code: string }>(
  `select id, code from public.sell_gift_card($1, null, 'Ana QA', null, null, null, null, null, $2, 'efectivo', false)`, [amount, santiago]))
const complete = (who: string, appt: string, card: string | null, amount: number, method: string | null = null) =>
  db.as(who).query(`update public.appointments set status = 'completada', gift_card_id = $2, gift_card_amount = $3, payment_method = $4 where id = $1`,
    [appt, card, amount, method])
const balance = async (card: string) => (await one(db.admin.query<{ balance: number }>(`select balance from public.gift_cards where id = $1`, [card]))).balance
const income = (appt: string) => db.admin.query<{ amount: number; method: string | null; voided: boolean }>(
  `select amount, method, voided_at is not null as voided from public.accounting_entries where appointment_id = $1 order by created_at`, [appt])

describe('S5 canje al completar la cita', () => {
  it('una giftcard que cubre toda la cita descuenta el precio, deja historial y la cita no suma ingreso', async () => {
    const card = await sell(100000)
    const appt = await book()
    await complete(admin, appt, card.id, 40000)
    expect(await balance(card.id)).toBe(60000)
    expect(await income(appt)).toEqual([])
    const moves = await db.as(owner).query<{ kind: string; amount: number; appointment_id: string; created_by: string }>(
      `select kind, amount, appointment_id, created_by from public.gift_card_movements where gift_card_id = $1 and kind = 'canje'`, [card.id])
    expect(moves).toEqual([{ kind: 'canje', amount: 40000, appointment_id: appt, created_by: admin }])
  })

  it('S4: con saldo menor al precio, la cita suma como ingreso solo la diferencia, con su medio de pago', async () => {
    const card = await sell(25000)
    const appt = await book()
    await complete(owner, appt, card.id, 25000, 'debito')
    expect(await balance(card.id)).toBe(0)
    expect(await income(appt)).toEqual([{ amount: 15000, method: 'debito', voided: false }])
  })

  it('deshacer la cita completada devuelve el monto al saldo y lo deja en el historial', async () => {
    const card = await sell(50000)
    const appt = await book()
    await complete(admin, appt, card.id, 40000)
    await db.as(admin).query(`update public.appointments set status = 'confirmada' where id = $1`, [appt])
    expect(await balance(card.id)).toBe(50000)
    const [a] = await db.admin.query<{ gift_card_id: string | null; gift_card_amount: number }>(
      `select gift_card_id, gift_card_amount from public.appointments where id = $1`, [appt])
    expect(a).toEqual({ gift_card_id: null, gift_card_amount: 0 })
    const kinds = await db.admin.query<{ kind: string; amount: number }>(
      `select kind, amount from public.gift_card_movements where gift_card_id = $1 and appointment_id = $2 order by created_at, kind desc`, [card.id, appt])
    expect(kinds).toEqual([{ kind: 'canje', amount: 40000 }, { kind: 'devolucion_saldo', amount: 40000 }])
    // se puede volver a completar y canjear de nuevo
    await complete(admin, appt, card.id, 40000)
    expect(await balance(card.id)).toBe(10000)
  })

  it('rechaza más que el saldo, más que el precio, giftcards vencidas o anuladas, y deja todo igual', async () => {
    const card = await sell(30000)
    const appt = await book()
    await expect(complete(admin, appt, card.id, 35000)).rejects.toThrow(/saldo/)
    const big = await sell(100000)
    await expect(complete(admin, appt, big.id, 45000)).rejects.toThrow(/precio/)
    await db.admin.query(`update public.gift_cards set sold_on = current_date - 400, expires_on = current_date - 1 where id = $1`, [card.id])
    await expect(complete(admin, appt, card.id, 10000)).rejects.toThrow(/vencid/)
    const voided = await sell(20000)
    await db.as(ceo).query(`select public.void_gift_card($1, 'error')`, [voided.id])
    await expect(complete(admin, appt, voided.id, 10000)).rejects.toThrow(/anulada/)
    const [a] = await db.admin.query<{ status: string }>(`select status from public.appointments where id = $1`, [appt])
    expect(a.status).toBe('agendada')
    expect(await balance(big.id)).toBe(100000)
  })

  it('sin completar no se descuenta nada aunque se intente guardar una giftcard en la cita', async () => {
    const card = await sell(30000)
    const appt = await book()
    await db.as(admin).query(`update public.appointments set gift_card_id = $2, gift_card_amount = 20000 where id = $1`, [appt, card.id])
    expect(await balance(card.id)).toBe(30000)
    const [a] = await db.admin.query<{ gift_card_id: string | null }>(`select gift_card_id from public.appointments where id = $1`, [appt])
    expect(a.gift_card_id).toBeNull()
  })

  it('dos citas sobre el mismo saldo: la segunda que no alcanza se rechaza y el saldo nunca queda negativo', async () => {
    const card = await sell(50000)
    const [a1, a2] = [await book(), await book()]
    const results = await Promise.allSettled([complete(admin, a1, card.id, 40000), complete(owner, a2, card.id, 40000)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await balance(card.id)).toBe(10000)
  })

  it('una giftcard con canjes ya no se puede anular', async () => {
    const card = await sell(60000)
    await complete(admin, await book(), card.id, 40000)
    await expect(db.as(ceo).query(`select public.void_gift_card($1, 'error')`, [card.id])).rejects.toThrow(/canjes/)
  })
})
