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

const role = async (id: string) =>
  (await db.admin.query<{ role: string; active: boolean }>('select role, active from public.staff where user_id = $1', [id]))[0]

describe('T7 usuarios y permisos (solo CEO)', () => {
  it('admin y nicole no cambian roles ni activan/desactivan', async () => {
    await expect(db.as(admin).query(`select public.set_staff_role($1, 'ceo')`, [nicole])).rejects.toThrow(/no autorizado/)
    await expect(db.as(admin).query(`select public.set_staff_role($1, 'ceo')`, [admin])).rejects.toThrow(/no autorizado/)
    await expect(db.as(nicole).query(`select public.set_staff_active($1, false)`, [admin])).rejects.toThrow(/no autorizado/)
    await expect(db.as(ceo, 'aal1').query(`select public.set_staff_role($1, 'admin')`, [nicole])).rejects.toThrow(/no autorizado/)
    await expect(db.anon().query(`select public.set_staff_role($1, 'admin')`, [nicole])).rejects.toThrow(/permission denied/)
  })

  it('el CEO cambia roles y queda auditado', async () => {
    await db.as(ceo).query(`select public.set_staff_role($1, 'admin')`, [nicole])
    expect((await role(nicole)).role).toBe('admin')
    await db.as(ceo).query(`select public.set_staff_role($1, 'nicole')`, [nicole])
    const audit = await db.as(ceo).query<{ action: string; actor: string; target: string; detail: { from: string; to: string } }>(
      `select action, actor, target, detail from public.audit_log where action = 'staff.role' order by at`)
    expect(audit).toHaveLength(2)
    expect(audit[0]).toMatchObject({ actor: ceo, target: nicole, detail: { from: 'nicole', to: 'admin' } })
  })

  it('nadie se cambia su propio rol ni se desactiva a sí mismo', async () => {
    await expect(db.as(ceo).query(`select public.set_staff_role($1, 'admin')`, [ceo])).rejects.toThrow(/propio/)
    await expect(db.as(ceo).query(`select public.set_staff_active($1, false)`, [ceo])).rejects.toThrow(/propio/)
  })

  it('siempre queda al menos un CEO activo', async () => {
    const ceo2 = await db.addStaff('ceo', { active: false })
    // reactivar y degradar al otro CEO es válido mientras quede uno
    await db.as(ceo).query(`select public.set_staff_active($1, true)`, [ceo2])
    await db.as(ceo).query(`select public.set_staff_role($1, 'admin')`, [ceo2])
    expect(await role(ceo2)).toEqual({ role: 'admin', active: true })
    const [{ n }] = await db.admin.query<{ n: number }>(`select count(*)::int as n from public.staff where role = 'ceo' and active`)
    expect(n).toBe(1)
  })

  it('desactivar a alguien le corta el acceso de inmediato', async () => {
    await db.as(ceo).query(`select public.set_staff_active($1, false)`, [nicole])
    expect(await db.as(nicole).query('select * from public.staff')).toHaveLength(0)
    await db.as(ceo).query(`select public.set_staff_active($1, true)`, [nicole])
  })

  it('la auditoría solo la lee el CEO y nadie la escribe directo', async () => {
    expect(await db.as(admin).query('select * from public.audit_log')).toHaveLength(0)
    await expect(db.anon().query('select * from public.audit_log')).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`insert into public.audit_log (action) values ('x')`)).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`delete from public.audit_log`)).rejects.toThrow(/permission denied/)
  })

  it('registrar un invitado es solo para service role y nunca como CEO', async () => {
    const invited = await db.createUser()
    await expect(
      db.as(ceo).query(`select public.register_invited_staff($1, $2, 'QA Invitada', 'nicole')`, [ceo, invited]),
    ).rejects.toThrow(/permission denied/)
    await expect(
      db.service().query(`select public.register_invited_staff($1, $2, 'QA', 'ceo')`, [ceo, invited]),
    ).rejects.toThrow(/admin o nicole/)
    await db.service().query(`select public.register_invited_staff($1, $2, 'QA Invitada', 'nicole')`, [ceo, invited])
    expect(await role(invited)).toEqual({ role: 'nicole', active: true })
    const [a] = await db.as(ceo).query<{ actor: string }>(`select actor from public.audit_log where action = 'staff.invite'`)
    expect(a.actor).toBe(ceo)
  })
})
