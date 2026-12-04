// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let admin: string, nicole: string
let santiago: string, calama: string, client: string, service: string, item: string, pro1: string, pro2: string

const one = async <T>(p: Promise<T[]>) => (await p)[0]

beforeAll(async () => {
  db = await createTestDb()
  admin = await db.addStaff('admin')
  nicole = await db.addStaff('owner')
  const sede = (n: string) => one(db.admin.query<{ id: string }>('select id from public.sedes where name = $1', [n]))
  santiago = (await sede('Santiago')).id
  calama = (await sede('Calama')).id
  client = (await one(db.as(nicole).query<{ id: string }>(`insert into public.clients (first_names) values ('Cliente QA') returning id`))).id
  service = (await one(db.as(admin).query<{ id: string }>(
    `insert into public.services (name, duration_min, price) values ('Peeling', 60, 40000) returning id`))).id
  item = (await one(db.as(admin).query<{ id: string }>(
    `insert into public.inventory_items (name, unit) values ('Ácido QA', 'ml') returning id`))).id
  await db.as(admin).query('insert into public.service_items (service_id, item_id, quantity) values ($1, $2, 3)', [service, item])
  await db.as(admin).query(`insert into public.inventory_movements (item_id, sede_id, delta, reason) values ($1, $2, 10, 'compra')`, [item, santiago])
  pro1 = (await one(db.as(admin).query<{ id: string }>(`insert into public.professionals (full_name) values ('Dra. Uno') returning id`))).id
  pro2 = (await one(db.as(admin).query<{ id: string }>(`insert into public.professionals (full_name) values ('Dra. Dos') returning id`))).id
  await db.as(admin).query('insert into public.professional_sedes values ($1, $2), ($3, $2)', [pro1, santiago, pro2])
})
afterAll(() => db.close())

const book = (who: string, pro: string, start: string, sede = santiago) =>
  one(db.as(who).query<{ id: string; ends_at: string; price: number; status: string }>(
    `insert into public.appointments (client_id, service_id, professional_id, sede_id, starts_at)
     values ($1, $2, $3, $4, $5) returning id, ends_at, price, status`,
    [client, service, pro, sede, start]))

const stock = async () =>
  Number((await one(db.admin.query<{ q: string }>(
    'select quantity as q from public.inventory_stock where item_id = $1 and sede_id = $2', [item, santiago]))).q)

describe('T4 citas', () => {
  let first: string

  it('anon no accede; nicole sin código (aal1) sí ve la agenda', async () => {
    await expect(db.anon().query('select * from public.appointments')).rejects.toThrow(/permission denied/)
    const [a] = await db.as(nicole, 'aal1').query<{ id: string; status: string }>(
      `insert into public.appointments (client_id, service_id, professional_id, sede_id, starts_at)
       values ($1, $2, $3, $4, '2026-12-20T10:00:00-03:00') returning id, status`, [client, service, pro2, santiago])
    expect(a.status).toBe('agendada')
    expect(await db.as(nicole, 'aal1').query('select id from public.appointments where id = $1', [a.id])).toHaveLength(1)
    await db.as(nicole, 'aal1').query(`update public.appointments set status = 'anulada' where id = $1`, [a.id])
  })

  it('nicole agenda: fin calculado con la duración, precio del servicio y estado agendada', async () => {
    const a = await book(nicole, pro1, '2026-12-10T10:00:00-03:00')
    first = a.id
    expect(new Date(a.ends_at).toISOString()).toBe('2026-12-10T14:00:00.000Z')
    expect(a.price).toBe(40000)
    expect(a.status).toBe('agendada')
  })

  it('I3: un profesional puede tener citas que se cruzan (la agenda avisa, no bloquea)', async () => {
    const cruce = await book(admin, pro1, '2026-12-10T10:30:00-03:00')
    await db.as(admin).query(`update public.appointments set status = 'anulada' where id = $1`, [cruce.id])
    // otro profesional a la misma hora sí, y la misma profesional justo al terminar también
    await book(admin, pro2, '2026-12-10T10:30:00-03:00')
    await book(admin, pro1, '2026-12-10T11:00:00-03:00')
  })

  it('una cita anulada libera el horario', async () => {
    await db.as(nicole).query(`update public.appointments set status = 'anulada' where id = $1`, [first])
    const again = await book(nicole, pro1, '2026-12-10T10:00:00-03:00')
    first = again.id
  })

  it('el profesional debe atender en la sede de la cita', async () => {
    await expect(book(nicole, pro1, '2026-12-11T10:00:00-03:00', calama)).rejects.toThrow(/no atiende en esa sede/)
  })

  it('completar descuenta los insumos una sola vez; revertir los devuelve', async () => {
    expect(await stock()).toBe(10)
    await db.as(nicole).query(`update public.appointments set status = 'completada' where id = $1`, [first])
    expect(await stock()).toBe(7)
    await db.as(nicole).query(`update public.appointments set notes = 'ok', status = 'completada' where id = $1`, [first])
    expect(await stock()).toBe(7)
    await db.as(nicole).query(`update public.appointments set status = 'confirmada' where id = $1`, [first])
    expect(await stock()).toBe(10)
    await db.as(nicole).query(`update public.appointments set status = 'completada' where id = $1`, [first])
    expect(await stock()).toBe(7)
    const movs = await db.admin.query<{ n: number }>(
      'select count(*)::int as n from public.inventory_movements where appointment_id = $1', [first])
    expect(movs[0].n).toBe(3)
  })

  it('nadie borra citas y los estados son los definidos', async () => {
    await expect(db.as(admin).query('delete from public.appointments where id = $1', [first])).rejects.toThrow(/permission denied/)
    await expect(
      db.as(nicole).query(`update public.appointments set status = 'otra' where id = $1`, [first]),
    ).rejects.toThrow(/check/)
  })

  it('las evoluciones pueden enlazar la cita', async () => {
    await db.as(nicole).query(`select public.add_clinical_note($1, 'Peeling ok', $2)`, [client, first])
    await expect(
      db.as(nicole).query(`select public.add_clinical_note($1, 'x', $2)`, [client, '00000000-0000-0000-0000-000000000000']),
    ).rejects.toThrow(/foreign key/)
  })
})
