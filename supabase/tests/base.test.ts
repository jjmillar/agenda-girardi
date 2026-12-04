// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, nicole: string, inactive: string, outsider: string

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  nicole = await db.addStaff('nicole')
  inactive = await db.addStaff('admin', { active: false })
  outsider = await db.createUser()
})
afterAll(() => db.close())

describe('T1 base: roles, MFA y RLS en staff', () => {
  it('anon no puede leer staff', async () => {
    await expect(db.anon().query('select * from public.staff')).rejects.toThrow(/permission denied/)
  })

  it('un usuario autenticado que no es staff no ve nada', async () => {
    expect(await db.as(outsider).query('select * from public.staff')).toHaveLength(0)
  })

  it('T18: admin y nicole entran sin código (aal1); el CEO sin código no tiene ningún permiso', async () => {
    expect(await db.as(admin, 'aal1').query('select * from public.staff')).toHaveLength(4)
    const [n] = await db.as(nicole, 'aal1').query('select public.is_staff() as s, public.can_manage() as m')
    expect(n).toEqual({ s: true, m: false })
    const [a] = await db.as(admin, 'aal1').query('select public.is_staff() as s, public.can_manage() as m, public.is_ceo() as c')
    expect(a).toEqual({ s: true, m: true, c: false })
    expect(await db.as(ceo, 'aal1').query('select * from public.staff')).toHaveLength(0)
    const [c] = await db.as(ceo, 'aal1').query('select public.is_staff() as s, public.can_manage() as m, public.is_ceo() as c, public.my_role() as r')
    expect(c).toEqual({ s: false, m: false, c: false, r: 'ceo' })
  })

  it('un staff inactivo no ve nada', async () => {
    expect(await db.as(inactive).query('select * from public.staff')).toHaveLength(0)
  })

  it('un staff activo con aal2 lee staff y conoce su rol', async () => {
    expect(await db.as(nicole).query('select * from public.staff')).toHaveLength(4)
    const [r] = await db.as(nicole).query('select public.my_role() as role, public.can_manage() as m, public.is_ceo() as c')
    expect(r).toEqual({ role: 'nicole', m: false, c: false })
    const [a] = await db.as(admin).query('select public.can_manage() as m, public.is_ceo() as c')
    expect(a).toEqual({ m: true, c: false })
    const [c] = await db.as(ceo).query('select public.can_manage() as m, public.is_ceo() as c')
    expect(c).toEqual({ m: true, c: true })
  })

  it('nadie escribe staff directamente, ni el CEO', async () => {
    await expect(
      db.as(ceo).query(`insert into public.staff (user_id, full_name, role) values ($1, 'x', 'ceo')`, [outsider]),
    ).rejects.toThrow()
    await expect(db.as(ceo).query(`update public.staff set role = 'ceo' where user_id = $1`, [nicole])).rejects.toThrow()
    await expect(db.as(ceo).query('delete from public.staff')).rejects.toThrow()
  })

  it('anon no puede ejecutar los helpers', async () => {
    await expect(db.anon().query('select public.is_staff()')).rejects.toThrow(/permission denied/)
  })

  it('las funciones nuevas no quedan ejecutables por anon por defecto', async () => {
    await db.admin.query('create function public.t1_probe() returns int language sql as $$ select 1 $$')
    await expect(db.anon().query('select public.t1_probe()')).rejects.toThrow(/permission denied/)
  })

  it('los helpers security definer fijan search_path', async () => {
    const rows = await db.admin.query<{ proname: string; cfg: string[] | null }>(
      `select proname, proconfig as cfg from pg_proc
       where pronamespace = 'public'::regnamespace and prosecdef`,
    )
    expect(rows.length).toBeGreaterThanOrEqual(4)
    for (const r of rows) expect(r.cfg?.some((c) => c.startsWith('search_path='))).toBe(true)
  })
})
