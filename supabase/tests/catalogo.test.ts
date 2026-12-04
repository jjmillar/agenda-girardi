// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, nicole: string
let santiago: string

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  nicole = await db.addStaff('nicole')
  santiago = (await db.admin.query<{ id: string }>(`select id from public.sedes where name = 'Santiago'`))[0].id
})
afterAll(() => db.close())

const TABLES = ['sedes', 'professionals', 'professional_sedes', 'services', 'inventory_items', 'service_items', 'inventory_movements']

describe('T2 catálogo: sedes, profesionales, servicios e inventario', () => {
  it('trae las 6 sedes precargadas', async () => {
    const rows = await db.as(nicole).query<{ name: string }>('select name from public.sedes order by name')
    expect(rows.map((r) => r.name)).toEqual(['Antofagasta', 'Arica', 'Calama', 'Iquique', 'La Serena', 'Santiago'])
  })

  it('anon no tiene permiso sobre ninguna tabla ni la vista de stock', async () => {
    for (const t of [...TABLES, 'inventory_stock']) {
      await expect(db.anon().query(`select * from public.${t}`)).rejects.toThrow(/permission denied/)
    }
  })

  it('T18: admin sin código ve el catálogo; el CEO sin código no ve nada', async () => {
    expect((await db.as(admin, 'aal1').query('select * from public.sedes')).length).toBeGreaterThan(0)
    expect(await db.as(ceo, 'aal1').query('select * from public.sedes')).toHaveLength(0)
  })

  it('nicole lee todo pero no escribe nada del catálogo', async () => {
    expect(await db.as(nicole).query('select * from public.services')).toEqual([])
    await expect(
      db.as(nicole).query(`insert into public.services (name, duration_min, price) values ('Facial', 60, 30000)`),
    ).rejects.toThrow(/row-level security/)
    await expect(
      db.as(nicole).query(`insert into public.inventory_items (name, unit) values ('Gel', 'ml')`),
    ).rejects.toThrow(/row-level security/)
    await expect(
      db.as(nicole).query(`insert into public.professionals (full_name) values ('Dra. QA')`),
    ).rejects.toThrow(/row-level security/)
    // update/delete silenciosos por RLS: no cambian filas
    await db.as(nicole).query(`update public.sedes set name = 'X' where name = 'Santiago'`)
    expect(await db.admin.query(`select 1 from public.sedes where name = 'Santiago'`)).toHaveLength(1)
  })

  it('admin arma un servicio con insumos y el stock por sede se calcula con alerta de mínimo', async () => {
    const [s] = await db.as(admin).query<{ id: string }>(
      `insert into public.services (name, category, duration_min, price) values ('Limpieza facial', 'Facial', 45, 25000) returning id`,
    )
    const [i] = await db.as(admin).query<{ id: string }>(
      `insert into public.inventory_items (name, sku, unit, cost, min_stock) values ('Gel exfoliante', 'GEL-01', 'ml', 5000, 10) returning id`,
    )
    await db.as(admin).query('insert into public.service_items (service_id, item_id, quantity) values ($1, $2, 15)', [s.id, i.id])

    // sin movimientos: aparece con 0 en cada sede y bajo mínimo
    const zero = await db.as(nicole).query<{ quantity: string; low: boolean }>(
      'select quantity, low from public.inventory_stock where item_id = $1 and sede_id = $2', [i.id, santiago])
    expect(zero.map((r) => ({ q: Number(r.quantity), low: r.low }))).toEqual([{ q: 0, low: true }])

    await db.as(admin).query(`insert into public.inventory_movements (item_id, sede_id, delta, reason) values ($1, $2, 20, 'compra')`, [i.id, santiago])
    let [st] = await db.as(nicole).query<{ quantity: string; low: boolean }>(
      'select quantity, low from public.inventory_stock where item_id = $1 and sede_id = $2', [i.id, santiago])
    expect({ q: Number(st.quantity), low: st.low }).toEqual({ q: 20, low: false })

    await db.as(ceo).query(`insert into public.inventory_movements (item_id, sede_id, delta, reason) values ($1, $2, -12, 'ajuste')`, [i.id, santiago])
    ;[st] = await db.as(nicole).query<{ quantity: string; low: boolean }>(
      'select quantity, low from public.inventory_stock where item_id = $1 and sede_id = $2', [i.id, santiago])
    expect({ q: Number(st.quantity), low: st.low }).toEqual({ q: 8, low: true })
  })

  it('los movimientos registran autor y no se editan ni se borran', async () => {
    const [m] = await db.admin.query<{ id: string; created_by: string }>('select id, created_by from public.inventory_movements order by created_at limit 1')
    expect(m.created_by).toBe(admin)
    await expect(db.as(ceo).query('update public.inventory_movements set delta = 99 where id = $1', [m.id])).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query('delete from public.inventory_movements where id = $1', [m.id])).rejects.toThrow(/permission denied/)
  })

  it('nicole no registra movimientos manuales', async () => {
    const [i] = await db.admin.query<{ id: string }>('select id from public.inventory_items limit 1')
    await expect(
      db.as(nicole).query(`insert into public.inventory_movements (item_id, sede_id, delta, reason) values ($1, $2, 5, 'compra')`, [i.id, santiago]),
    ).rejects.toThrow(/row-level security/)
  })

  it('valida montos, duraciones y largos', async () => {
    await expect(db.as(admin).query(`insert into public.services (name, duration_min, price) values ('X', 30, -1)`)).rejects.toThrow(/check/)
    await expect(db.as(admin).query(`insert into public.services (name, duration_min, price) values ('X', 0, 1)`)).rejects.toThrow(/check/)
    await expect(db.as(admin).query(`insert into public.services (name, duration_min, price) values ($1, 30, 1)`, ['x'.repeat(121)])).rejects.toThrow(/check/)
    await expect(db.as(admin).query(`insert into public.services (name, duration_min, price, color) values ('X', 30, 1, 'red;}')`)).rejects.toThrow(/check/)
    await expect(db.as(admin).query(`insert into public.inventory_movements (item_id, sede_id, delta, reason) values ((select id from public.inventory_items limit 1), $1, 0, 'compra')`, [santiago])).rejects.toThrow(/check/)
  })

  it('T16: una sola política de lectura por tabla (las de escritura no incluyen SELECT)', async () => {
    const rows = await db.admin.query<{ tablename: string; n: number }>(
      `select tablename, count(*)::int as n from pg_policies
       where schemaname = 'public' and permissive = 'PERMISSIVE' and 'authenticated' = any(roles) and cmd in ('SELECT', 'ALL')
       group by tablename having count(*) > 1`)
    expect(rows).toEqual([])
  })

  it('T16: nicole sigue leyendo el catálogo y sin poder editarlo; admin edita y borra', async () => {
    expect((await db.as(nicole).query('select * from public.services')).length).toBeGreaterThan(0)
    await expect(db.as(nicole).query(`insert into public.services (name, duration_min, price) values ('N', 30, 1)`)).rejects.toThrow(/row-level security/)
    expect(await db.as(nicole).query(`update public.services set price = 1 returning id`)).toHaveLength(0)
    const [s] = await db.as(admin).query<{ id: string }>(`insert into public.services (name, duration_min, price) values ('Borrable', 30, 1) returning id`)
    expect(await db.as(admin).query(`update public.services set price = 2 where id = $1 returning id`, [s.id])).toHaveLength(1)
    expect(await db.as(nicole).query(`delete from public.services where id = $1 returning id`, [s.id])).toHaveLength(0)
    expect(await db.as(admin).query(`delete from public.services where id = $1 returning id`, [s.id])).toHaveLength(1)
  })
})
