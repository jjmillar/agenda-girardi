// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, owner: string
let sede: string, service: string, pro: string, withMail: string, noMail: string

const one = async <T>(p: Promise<T[]>) => (await p)[0]

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  owner = await db.addStaff('owner')
  sede = (await one(db.admin.query<{ id: string }>(`update public.sedes set address = 'Av. Apoquindo 4500' where name = 'Santiago' returning id`))).id
  service = (await one(db.as(admin).query<{ id: string }>(`insert into public.services (name, duration_min, price) values ('Peeling', 60, 40000) returning id`))).id
  pro = (await one(db.as(admin).query<{ id: string }>(`insert into public.professionals (full_name) values ('Dra. QA') returning id`))).id
  withMail = (await one(db.as(owner).query<{ id: string }>(`insert into public.clients (first_names, last_name_p, email) values ('Ana', 'QA', 'ana@example.com') returning id`))).id
  noMail = (await one(db.as(owner).query<{ id: string }>(`insert into public.clients (first_names) values ('Bea') returning id`))).id
  await db.as(ceo).query(`update public.clinic_settings set booking_policies = 'Llega 10 minutos antes.'`)
})
afterAll(() => db.close())

const book = (client: string, start: string) => one(db.as(admin).query<{ id: string }>(
  `insert into public.appointments (client_id, service_id, professional_id, sede_id, starts_at) values ($1, $2, $3, $4, $5) returning id`,
  [client, service, pro, sede, start]))
type Claim = { claim_booking_email: Record<string, unknown> | null }
const claim = (who: string, appt: string) => one(db.as(who).query<Claim>(`select public.claim_booking_email($1)`, [appt])).then((r) => r.claim_booking_email)

describe('C4 correo de confirmación de reserva', () => {
  it('entrega los datos del correo una sola vez y marca la cita', async () => {
    const a = await book(withMail, '2026-12-10T10:00:00-03:00')
    expect(await claim(owner, a.id)).toEqual({
      to: 'ana@example.com', first_name: 'Ana', service: 'Peeling', professional: 'Dra. QA', sede: 'Santiago',
      address: 'Av. Apoquindo 4500', starts_at: expect.any(String), duration_min: 60, policies: 'Llega 10 minutos antes.',
    })
    const [r] = await db.admin.query<{ sent: boolean }>('select confirmation_email_at is not null as sent from public.appointments where id = $1', [a.id])
    expect(r.sent).toBe(true)
    expect(await claim(owner, a.id)).toBeNull()
  })

  it('no envía si el cliente no tiene correo, si la cita está anulada o si el envío está desactivado', async () => {
    expect(await claim(admin, (await book(noMail, '2026-12-11T10:00:00-03:00')).id)).toBeNull()
    const b = await book(withMail, '2026-12-12T10:00:00-03:00')
    await db.as(admin).query(`update public.appointments set status = 'anulada' where id = $1`, [b.id])
    expect(await claim(admin, b.id)).toBeNull()
    await db.as(ceo).query(`update public.clinic_settings set booking_email_enabled = false`)
    expect(await claim(admin, (await book(withMail, '2026-12-13T10:00:00-03:00')).id)).toBeNull()
    await db.as(ceo).query(`update public.clinic_settings set booking_email_enabled = true`)
  })

  it('solo el equipo puede pedirlo; liberar la marca es solo del servidor', async () => {
    const c = await book(withMail, '2026-12-14T10:00:00-03:00')
    await expect(db.anon().query(`select public.claim_booking_email($1)`, [c.id])).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo, 'aal1').query(`select public.claim_booking_email($1)`, [c.id])).rejects.toThrow(/no autorizado/)
    await claim(admin, c.id)
    await expect(db.as(ceo).query(`select public.release_booking_email($1)`, [c.id])).rejects.toThrow(/permission denied/)
    await db.service().query(`select public.release_booking_email($1)`, [c.id])
    expect(await claim(admin, c.id)).not.toBeNull()
  })

  it('el equipo no puede borrar ni falsear la marca de enviado (evita reenvíos en masa)', async () => {
    const d = await book(withMail, '2026-12-15T10:00:00-03:00')
    await claim(admin, d.id)
    await db.as(admin).query(`update public.appointments set confirmation_email_at = null where id = $1`, [d.id])
    expect(await claim(admin, d.id)).toBeNull()
    const e = await book(withMail, '2026-12-16T10:00:00-03:00')
    await db.as(admin).query(`update public.appointments set confirmation_email_at = now() where id = $1`, [e.id])
    expect(await claim(admin, e.id)).not.toBeNull()
  })
})
