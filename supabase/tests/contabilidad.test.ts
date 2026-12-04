// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, owner: string
let santiago: string, client: string, service: string, pro: string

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

const book = (start: string) =>
  one(db.as(admin).query<{ id: string }>(
    `insert into public.appointments (client_id, service_id, professional_id, sede_id, starts_at)
     values ($1, $2, $3, $4, $5) returning id`, [client, service, pro, santiago, start]))

const entriesOf = (appt: string) =>
  db.admin.query<{ kind: string; amount: number; category: string; method: string | null; source: string; occurred_on: string; voided: boolean }>(
    `select kind, amount, category, method, source, occurred_on::text, voided_at is not null as voided
     from public.accounting_entries where appointment_id = $1 order by created_at`, [appt])

describe('C2 contabilidad', () => {
  it('solo CEO y Owner ven y registran; admin, anon y CEO sin código no', async () => {
    await expect(db.anon().query('select * from public.accounting_entries')).rejects.toThrow(/permission denied/)
    await db.as(owner, 'aal1').query(
      `insert into public.accounting_entries (kind, amount, category, sede_id, method, note)
       values ('egreso', 350000, 'Arriendo', $1, 'transferencia', 'Diciembre')`, [santiago])
    expect(await db.as(owner, 'aal1').query('select * from public.accounting_entries')).toHaveLength(1)
    expect(await db.as(ceo).query('select * from public.accounting_entries')).toHaveLength(1)
    expect(await db.as(admin).query('select * from public.accounting_entries')).toHaveLength(0)
    expect(await db.as(ceo, 'aal1').query('select * from public.accounting_entries')).toHaveLength(0)
    await expect(db.as(admin).query(
      `insert into public.accounting_entries (kind, amount, category) values ('egreso', 1000, 'Insumos')`)).rejects.toThrow(/row-level security/)
    const [e] = await db.admin.query<{ created_by: string; source: string }>('select created_by, source from public.accounting_entries')
    expect(e).toEqual({ created_by: owner, source: 'manual' })
  })

  it('valida montos y que la categoría corresponda al tipo', async () => {
    const ins = (kind: string, amount: number, category: string) => db.as(ceo).query(
      `insert into public.accounting_entries (kind, amount, category) values ($1, $2, $3)`, [kind, amount, category])
    await expect(ins('egreso', 0, 'Insumos')).rejects.toThrow(/check/)
    await expect(ins('egreso', 1000, 'Citas')).rejects.toThrow(/check/)
    await expect(ins('ingreso', 1000, 'Arriendo')).rejects.toThrow(/check/)
    await ins('ingreso', 15000, 'Venta de productos')
    // a mano no se pueden crear movimientos "de cita" ni "de devolución"
    await expect(db.as(ceo).query(
      `insert into public.accounting_entries (kind, amount, category, source) values ('ingreso', 1000, 'Citas', 'cita')`)).rejects.toThrow(/row-level security/)
  })

  it('una cita completada suma un ingreso con su precio, sede, fecha y medio de pago', async () => {
    const a = await book('2026-12-10T10:00:00-03:00')
    await db.as(admin).query(`update public.appointments set status = 'confirmada' where id = $1`, [a.id])
    expect(await entriesOf(a.id)).toEqual([])
    await db.as(admin).query(`update public.appointments set status = 'completada', payment_method = 'debito' where id = $1`, [a.id])
    expect(await entriesOf(a.id)).toEqual([
      { kind: 'ingreso', amount: 40000, category: 'Citas', method: 'debito', source: 'cita', occurred_on: '2026-12-10', voided: false },
    ])
    // cambiar el medio de pago actualiza el mismo ingreso
    await db.as(admin).query(`update public.appointments set payment_method = 'efectivo' where id = $1`, [a.id])
    expect((await entriesOf(a.id)).map((e) => [e.method, e.voided])).toEqual([['efectivo', false]])
    // si deja de estar completada, el ingreso se anula; al volver se registra otro
    await db.as(admin).query(`update public.appointments set status = 'confirmada' where id = $1`, [a.id])
    expect((await entriesOf(a.id)).map((e) => e.voided)).toEqual([true])
    await db.as(admin).query(`update public.appointments set status = 'completada' where id = $1`, [a.id])
    expect((await entriesOf(a.id)).map((e) => e.voided)).toEqual([true, false])
  })

  it('el medio de pago se valida', async () => {
    const a = await book('2026-12-11T10:00:00-03:00')
    await expect(db.as(admin).query(`update public.appointments set payment_method = 'bitcoin' where id = $1`, [a.id])).rejects.toThrow(/check/)
  })

  it('nada se borra ni se edita: se anula con motivo, y solo los movimientos manuales', async () => {
    await expect(db.as(ceo).query('delete from public.accounting_entries')).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`update public.accounting_entries set amount = 1`)).rejects.toThrow(/permission denied/)
    const [m] = await db.admin.query<{ id: string }>(`select id from public.accounting_entries where category = 'Arriendo'`)
    await expect(db.as(admin).query(`select public.void_accounting_entry($1, 'x')`, [m.id])).rejects.toThrow(/no autorizado/)
    await db.as(owner).query(`select public.void_accounting_entry($1, 'Monto equivocado')`, [m.id])
    const [v] = await db.admin.query<{ voided_by: string; void_reason: string }>(
      'select voided_by, void_reason from public.accounting_entries where id = $1', [m.id])
    expect(v).toEqual({ voided_by: owner, void_reason: 'Monto equivocado' })
    await expect(db.as(owner).query(`select public.void_accounting_entry($1, 'otra vez')`, [m.id])).rejects.toThrow(/ya está anulado/)
    const [c] = await db.admin.query<{ id: string }>(`select id from public.accounting_entries where source = 'cita' and voided_at is null limit 1`)
    await expect(db.as(ceo).query(`select public.void_accounting_entry($1, 'x')`, [c.id])).rejects.toThrow(/se anula desde la cita/)
  })
})
