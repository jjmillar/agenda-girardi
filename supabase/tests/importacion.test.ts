// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
})
afterAll(() => db.close())

describe('I4 vínculos de importación', () => {
  it('el service_role registra el ID externo de cada contacto, cita o servicio, sin repetir', async () => {
    const id = '00000000-0000-4000-8000-000000000001'
    await db.service().query(`insert into public.import_links (source, entity, external_id, local_id) values ('agendapia', 'client', 'x1', $1)`, [id])
    await expect(db.service().query(`insert into public.import_links (source, entity, external_id, local_id) values ('agendapia', 'client', 'x1', $1)`, [id]))
      .rejects.toThrow(/duplicate|unique/)
    await expect(db.service().query(`insert into public.import_links (source, entity, external_id, local_id) values ('agendapia', 'otra', 'x2', $1)`, [id]))
      .rejects.toThrow(/check/)
  })

  it('el equipo (incluido el CEO) no lee ni escribe los vínculos', async () => {
    for (const who of [db.as(ceo, 'aal2'), db.as(admin)]) {
      await expect(who.query('select * from public.import_links')).rejects.toThrow(/permission denied/)
      await expect(who.query(`insert into public.import_links (source, entity, external_id, local_id) values ('agendapia', 'client', 'y', gen_random_uuid())`))
        .rejects.toThrow(/permission denied/)
    }
    await expect(db.anon().query('select * from public.import_links')).rejects.toThrow(/permission denied/)
  })
})
