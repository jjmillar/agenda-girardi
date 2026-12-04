// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, owner: string

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  owner = await db.addStaff('owner')
})
afterAll(() => db.close())

describe('C4 políticas de reserva', () => {
  it('hay una sola fila de configuración, con el correo de reserva activado', async () => {
    const rows = await db.as(admin).query<{ booking_email_enabled: boolean }>('select booking_email_enabled from public.clinic_settings')
    expect(rows).toEqual([{ booking_email_enabled: true }])
    await expect(db.admin.query(`insert into public.clinic_settings (id) values (2)`)).rejects.toThrow(/check|duplicate/)
  })

  it('todo el equipo lee las políticas; solo el CEO las edita', async () => {
    await db.as(ceo).query(`update public.clinic_settings set booking_policies = $1`, ['Llega 10 minutos antes.'])
    const [r] = await db.as(owner, 'aal1').query<{ booking_policies: string; updated_by: string }>('select booking_policies, updated_by from public.clinic_settings')
    expect(r).toEqual({ booking_policies: 'Llega 10 minutos antes.', updated_by: ceo })
    expect(await db.as(admin).query(`update public.clinic_settings set booking_policies = 'x' returning id`)).toHaveLength(0)
    expect(await db.as(owner).query(`update public.clinic_settings set booking_policies = 'x' returning id`)).toHaveLength(0)
    await expect(db.anon().query('select * from public.clinic_settings')).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query('delete from public.clinic_settings')).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`update public.clinic_settings set booking_policies = $1`, ['x'.repeat(8001)])).rejects.toThrow(/check/)
  })
})
