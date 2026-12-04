// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type TestDb } from './db'

let db: TestDb
let ceo: string, admin: string, owner: string
let santiago: string, client: string
let caseId: string

const one = async <T>(p: Promise<T[]>) => (await p)[0]

beforeAll(async () => {
  db = await createTestDb()
  ceo = await db.addStaff('ceo')
  admin = await db.addStaff('admin')
  owner = await db.addStaff('owner')
  santiago = (await one(db.admin.query<{ id: string }>(`select id from public.sedes where name = 'Santiago'`))).id
  client = (await one(db.as(owner).query<{ id: string }>(`insert into public.clients (first_names) values ('Cliente QA') returning id`))).id
})
afterAll(() => db.close())

const NEW_CASE = `insert into public.refunds (client_id, contact_name, contact_phone, contact_email, sede_id, amount, reason, details)
  values ($1, 'Ana QA', '+56911111111', 'ana@example.com', $2, 49900, 'No pudo asistir por enfermedad', 'Avisó con 2 días')
  returning id, status, created_by`

describe('C3 devoluciones', () => {
  it('cualquiera del equipo crea un caso; nace pendiente y con su autor', async () => {
    const r = await one(db.as(admin).query<{ id: string; status: string; created_by: string }>(NEW_CASE, [client, santiago]))
    caseId = r.id
    expect(r).toMatchObject({ status: 'pendiente', created_by: admin })
    await expect(db.anon().query('select * from public.refunds')).rejects.toThrow(/permission denied/)
    // no se puede crear ya aprobado ni a nombre de otro
    const [forged] = await db.as(owner).query<{ status: string; created_by: string }>(
      `insert into public.refunds (contact_name, amount, reason, status, created_by, decided_by)
       values ('X', 1000, 'Motivo', 'aprobada', $1, $1) returning status, created_by`, [ceo])
    expect(forged).toEqual({ status: 'pendiente', created_by: owner })
  })

  it('todo el equipo (admin incluido) ve los casos y agrega notas de seguimiento', async () => {
    expect(await db.as(admin).query('select id from public.refunds')).toHaveLength(2)
    expect(await db.as(owner, 'aal1').query('select id from public.refunds')).toHaveLength(2)
    await db.as(admin).query(`insert into public.refund_notes (refund_id, body) values ($1, 'Llamé a la clienta')`, [caseId])
    await db.as(owner).query(`insert into public.refund_notes (refund_id, body) values ($1, 'Revisé la cita')`, [caseId])
    const notes = await db.as(admin).query<{ body: string; author: string }>(
      'select body, author from public.refund_notes where refund_id = $1 order by created_at', [caseId])
    expect(notes).toEqual([{ body: 'Llamé a la clienta', author: admin }, { body: 'Revisé la cita', author: owner }])
    await expect(db.as(ceo).query('update public.refund_notes set body = $1', ['x'])).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query('delete from public.refund_notes')).rejects.toThrow(/permission denied/)
  })

  it('el equipo corrige los datos del caso, pero no su estado ni la decisión; nadie borra', async () => {
    await db.as(admin).query(`update public.refunds set details = 'Avisó con 3 días', amount = 39900 where id = $1`, [caseId])
    await expect(db.as(admin).query(`update public.refunds set status = 'aprobada' where id = $1`, [caseId])).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query(`update public.refunds set decided_by = $1 where id = $2`, [ceo, caseId])).rejects.toThrow(/permission denied/)
    await expect(db.as(ceo).query('delete from public.refunds')).rejects.toThrow(/permission denied/)
  })

  it('solo el CEO decide si corresponde, con su evaluación', async () => {
    await expect(db.as(admin).query(`select public.decide_refund($1, true, 'ok')`, [caseId])).rejects.toThrow(/no autorizado/)
    await expect(db.as(owner).query(`select public.decide_refund($1, true, 'ok')`, [caseId])).rejects.toThrow(/no autorizado/)
    await expect(db.as(ceo, 'aal1').query(`select public.decide_refund($1, true, 'ok')`, [caseId])).rejects.toThrow(/no autorizado/)
    await expect(db.as(ceo).query(`select public.mark_refund_paid($1, 'transferencia', '2026-12-05')`, [caseId])).rejects.toThrow(/aprobada/)
    await db.as(ceo).query(`select public.decide_refund($1, true, 'Corresponde: avisó a tiempo')`, [caseId])
    const [r] = await db.admin.query<{ status: string; decided_by: string; decision_note: string }>(
      'select status, decided_by, decision_note from public.refunds where id = $1', [caseId])
    expect(r).toEqual({ status: 'aprobada', decided_by: ceo, decision_note: 'Corresponde: avisó a tiempo' })
    await expect(db.as(ceo).query(`select public.decide_refund($1, false, 'no')`, [caseId])).rejects.toThrow(/pendiente/)
    // ya decidido, el equipo no edita el monto
    expect(await db.as(admin).query(`update public.refunds set amount = 1 where id = $1 returning id`, [caseId])).toHaveLength(0)
  })

  it('al marcarla pagada (solo CEO) se resta en Contabilidad como gasto de Devoluciones', async () => {
    await expect(db.as(owner).query(`select public.mark_refund_paid($1, 'transferencia', '2026-12-05')`, [caseId])).rejects.toThrow(/no autorizado/)
    await db.as(ceo).query(`select public.mark_refund_paid($1, 'transferencia', '2026-12-05')`, [caseId])
    const [r] = await db.admin.query<{ status: string; paid_by: string; paid_on: string }>(
      'select status, paid_by, paid_on::text from public.refunds where id = $1', [caseId])
    expect(r).toEqual({ status: 'pagada', paid_by: ceo, paid_on: '2026-12-05' })
    const entries = await db.as(owner).query<{ kind: string; amount: number; category: string; source: string; method: string; occurred_on: string; sede_id: string }>(
      `select kind, amount, category, source, method, occurred_on::text, sede_id from public.accounting_entries where refund_id = $1`, [caseId])
    expect(entries).toEqual([{ kind: 'egreso', amount: 39900, category: 'Devoluciones', source: 'devolucion', method: 'transferencia', occurred_on: '2026-12-05', sede_id: santiago }])
    await expect(db.as(ceo).query(`select public.mark_refund_paid($1, 'efectivo', '2026-12-06')`, [caseId])).rejects.toThrow(/aprobada/)
  })

  it('un caso rechazado queda con su evaluación y no se puede pagar', async () => {
    const [r] = await db.as(owner).query<{ id: string }>(
      `insert into public.refunds (contact_name, amount, reason) values ('Bea QA', 20000, 'Cambio de opinión') returning id`)
    await db.as(ceo).query(`select public.decide_refund($1, false, 'No corresponde según políticas')`, [r.id])
    await expect(db.as(ceo).query(`select public.mark_refund_paid($1, 'efectivo', '2026-12-05')`, [r.id])).rejects.toThrow(/aprobada/)
  })

  it('valida montos, largos y medios de pago', async () => {
    await expect(db.as(admin).query(`insert into public.refunds (contact_name, amount, reason) values ('X', 0, 'M')`)).rejects.toThrow(/check/)
    await expect(db.as(admin).query(`insert into public.refunds (contact_name, amount, reason) values ('X', 1, '  ')`)).rejects.toThrow(/check/)
    await expect(db.as(admin).query(`insert into public.refunds (contact_name, amount, reason) values ($1, 1, 'M')`, ['x'.repeat(121)])).rejects.toThrow(/check/)
  })
})
