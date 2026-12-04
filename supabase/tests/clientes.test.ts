// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, nicole: string, outsider: string
let clientId: string

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  nicole = await db.addStaff('nicole')
  outsider = await db.createUser()
})
afterAll(() => db.close())

const NEW_CLIENT = `insert into public.clients (first_names, last_name_p, last_name_m, rut, phone)
  values ('Ana QA', 'Prueba', 'Test', $1, '+56911111111') returning id, rut`

describe('T3 clientes y ficha clínica', () => {
  it('valida el RUT chileno con dígito verificador', async () => {
    const q = (r: string) => db.admin.query<{ ok: boolean }>('select public.rut_valido($1) as ok', [r])
    expect((await q('12.345.678-5'))[0].ok).toBe(true)
    expect((await q('11.111.111-1'))[0].ok).toBe(true)
    expect((await q('7.654.321-6'))[0].ok).toBe(true)
    expect((await q('12.345.678-0'))[0].ok).toBe(false)
    expect((await q('abc'))[0].ok).toBe(false)
  })

  it('nicole crea un cliente; el RUT se normaliza y es único', async () => {
    const [c] = await db.as(nicole).query<{ id: string; rut: string }>(NEW_CLIENT, ['12.345.678-5'])
    clientId = c.id
    expect(c.rut).toBe('12345678-5')
    await expect(db.as(admin).query(NEW_CLIENT, ['12345678-5'])).rejects.toThrow(/duplicate|unique/)
    await expect(db.as(admin).query(NEW_CLIENT, ['12.345.678-0'])).rejects.toThrow(/check/)
  })

  it('anon no accede a clientes ni a la ficha; no-staff no ve nada; nicole sin código (aal1) sí', async () => {
    await expect(db.anon().query('select * from public.clients')).rejects.toThrow(/permission denied/)
    await expect(db.anon().query('select public.open_clinical_record($1)', [clientId])).rejects.toThrow(/permission denied/)
    expect(await db.as(nicole, 'aal1').query('select * from public.clients')).toHaveLength(1)
    expect(await db.as(ceo, 'aal1').query('select * from public.clients')).toHaveLength(0)
    expect(await db.as(outsider).query('select * from public.clients')).toHaveLength(0)
  })

  it('nadie borra clientes', async () => {
    await expect(db.as(ceo).query('delete from public.clients where id = $1', [clientId])).rejects.toThrow(/permission denied/)
  })

  it('la ficha no se lee directo: solo con open_clinical_record, que deja registro', async () => {
    for (const t of ['clinical_records', 'clinical_notes', 'clinical_access_log']) {
      await expect(db.as(nicole).query(`select * from public.${t}`)).rejects.toThrow(/permission denied/)
    }
    await db.as(nicole).query(`select public.save_clinical_record($1, $2::jsonb)`, [
      clientId,
      JSON.stringify({ allergies: 'Penicilina', fitzpatrick: 3, smoker: false }),
    ])
    const [r] = await db.as(nicole).query<{ f: { record: { allergies: string; fitzpatrick: number }; notes: unknown[]; notes_total: number } }>(
      'select public.open_clinical_record($1) as f', [clientId])
    expect(r.f.record.allergies).toBe('Penicilina')
    expect(r.f.record.fitzpatrick).toBe(3)
    const log = await db.admin.query<{ user_id: string; action: string }>(
      'select user_id, action from public.clinical_access_log where client_id = $1 order by at', [clientId])
    expect(log).toEqual([
      { user_id: nicole, action: 'save' },
      { user_id: nicole, action: 'open' },
    ])
  })

  it('el CEO sin código o sin staff: las RPC de ficha fallan', async () => {
    await expect(db.as(ceo, 'aal1').query('select public.open_clinical_record($1)', [clientId])).rejects.toThrow(/no autorizado/)
    await expect(db.as(outsider).query(`select public.add_clinical_note($1, 'x')`, [clientId])).rejects.toThrow(/no autorizado/)
  })

  it('save_clinical_record ignora campos desconocidos y valida rangos', async () => {
    await expect(
      db.as(admin).query(`select public.save_clinical_record($1, '{"fitzpatrick": 9}'::jsonb)`, [clientId]),
    ).rejects.toThrow(/check/)
    await db.as(admin).query(`select public.save_clinical_record($1, '{"medications": "Ninguno", "hack": "x"}'::jsonb)`, [clientId])
    const [r] = await db.as(admin).query<{ f: { record: Record<string, unknown> } }>('select public.open_clinical_record($1) as f', [clientId])
    expect(r.f.record.medications).toBe('Ninguno')
    expect(r.f.record.allergies).toBe('Penicilina') // no se pisa lo que no viene
    expect(r.f.record).not.toHaveProperty('hack')
  })

  it('las evoluciones son append-only; una corrección referencia la anterior del mismo cliente', async () => {
    const [n1] = await db.as(nicole).query<{ id: string }>(`select public.add_clinical_note($1, 'Limpieza facial sin incidencias') as id`, [clientId])
    for (let i = 2; i <= 5; i++) await db.as(admin).query(`select public.add_clinical_note($1, $2)`, [clientId, `Sesión ${i}`])
    await db.as(admin).query(`select public.add_clinical_note($1, 'Corrige: fue peeling', null, null, null, $2)`, [clientId, n1.id])

    const [r] = await db.as(nicole).query<{ f: { notes: { body: string; author_name: string; corrects_note_id: string | null }[]; notes_total: number } }>(
      'select public.open_clinical_record($1, 3) as f', [clientId])
    expect(r.f.notes_total).toBe(6)
    expect(r.f.notes).toHaveLength(3)
    expect(r.f.notes[0].body).toBe('Corrige: fue peeling')
    expect(r.f.notes[0].corrects_note_id).toBe(n1.id)

    const [other] = await db.as(nicole).query<{ id: string }>(NEW_CLIENT, ['11.111.111-1'])
    await expect(
      db.as(nicole).query(`select public.add_clinical_note($1, 'x', null, null, null, $2)`, [other.id, n1.id]),
    ).rejects.toThrow(/otro cliente/)
    await expect(db.as(nicole).query(`select public.add_clinical_note($1, '   ')`, [clientId])).rejects.toThrow(/check/)

    // ni siquiera el dueño de la base vía authenticated puede editar/borrar
    await expect(db.as(ceo).query(`update public.clinical_notes set body = 'x'`)).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`delete from public.clinical_notes`)).rejects.toThrow(/permission denied/)
  })

  it('solo el CEO lee el registro de accesos (vía RPC)', async () => {
    const rows = await db.as(ceo).query<{ n: number }>('select count(*)::int as n from public.clinical_access_log_for($1)', [clientId])
    expect(rows[0].n).toBeGreaterThan(0)
    await expect(db.as(admin).query('select * from public.clinical_access_log_for($1)', [clientId])).rejects.toThrow(/no autorizado/)
  })

  it('archivos: bucket privado fichas; staff sube y lista, anon no, nadie borra', async () => {
    const [b] = await db.admin.query<{ public: boolean }>(`select public from storage.buckets where id = 'fichas'`)
    expect(b.public).toBe(false)
    const path = `${clientId}/foto-1.jpg`
    await db.as(nicole).query(`insert into storage.objects (bucket_id, name) values ('fichas', $1)`, [path])
    await db.as(nicole).query(
      `insert into public.client_files (client_id, path, kind, label) values ($1, $2, 'foto', 'Antes')`, [clientId, path])
    expect(await db.as(admin).query(`select * from storage.objects where bucket_id = 'fichas'`)).toHaveLength(1)
    expect(await db.as(admin).query(`select * from public.client_files where client_id = $1`, [clientId])).toHaveLength(1)
    expect(await db.anon().query(`select * from storage.objects where bucket_id = 'fichas'`)).toHaveLength(0)
    await expect(db.anon().query(`insert into storage.objects (bucket_id, name) values ('fichas', 'x/y.jpg')`)).rejects.toThrow(/row-level security/)
    await db.as(ceo).query(`delete from storage.objects where bucket_id = 'fichas'`)
    expect(await db.admin.query(`select * from storage.objects where bucket_id = 'fichas'`)).toHaveLength(1)
    await expect(
      db.as(nicole).query(`insert into public.client_files (client_id, path, kind) values ($1, 'otro/x.jpg', 'foto')`, [clientId]),
    ).rejects.toThrow(/check/)
  })
})
