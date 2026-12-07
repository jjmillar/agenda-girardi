// Supabase simulado para tests de pantallas: tablas como fixtures, errores configurables y registro de escrituras.
type Row = Record<string, unknown>
type PgError = { code: string; message: string }

export interface MockState {
  tables: Record<string, Row[]>
  errors: Record<string, PgError | undefined>
  rpc: Record<string, unknown>
  writes: { table: string; op: string; values: unknown }[]
  invokes: { name: string; body: unknown }[]
}

export const mock: MockState = { tables: {}, errors: {}, rpc: {}, writes: [], invokes: [] }

export function resetMock(tables: Record<string, Row[]> = {}) {
  mock.tables = tables
  mock.errors = {}
  mock.rpc = {}
  mock.writes = []
  mock.invokes = []
}

function builder(table: string) {
  let op = 'select'
  let values: unknown
  let slice: [number, number] | null = null
  const result = () => {
    if (op !== 'select') {
      mock.writes.push({ table, op, values })
      const err = mock.errors[table]
      if (err) return { data: null, error: err }
      const row = Array.isArray(values) ? values[0] : values
      return { data: { id: 'new-id', ...(row as Row) }, error: null }
    }
    const rows = mock.tables[table] ?? []
    return { data: slice ? rows.slice(slice[0], slice[1] + 1) : rows, error: null }
  }
  const q: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'neq', 'gte', 'lt', 'lte', 'gt', 'order', 'or', 'ilike', 'in', 'limit', 'range', 'is', 'not', 'match', 'filter']) {
    q[m] = () => q
  }
  q.range = (from: number, to: number) => { slice = [from, to]; mock.writes.push({ table, op: 'range', values: [from, to] }); return q }
  q.insert = (v: unknown) => { op = 'insert'; values = v; return q }
  q.update = (v: unknown) => { op = 'update'; values = v; return q }
  q.upsert = (v: unknown) => { op = 'upsert'; values = v; return q }
  q.delete = () => { op = 'delete'; return q }
  q.single = async () => {
    const r = result()
    return { ...r, data: Array.isArray(r.data) ? r.data[0] ?? null : r.data }
  }
  q.maybeSingle = q.single
  q.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, ko)
  return q
}

export const supabaseMock = {
  from: (t: string) => builder(t),
  rpc: async (name: string, args: unknown) => {
    mock.writes.push({ table: `rpc:${name}`, op: 'rpc', values: args })
    const v = mock.rpc[name]
    if (v && typeof v === 'object' && 'error' in (v as object)) return v
    return { data: v ?? null, error: null }
  },
  channel: () => {
    const ch = { on: () => ch, subscribe: () => ch }
    return ch
  },
  removeChannel: () => {},
  functions: {
    invoke: async (name: string, opts: { body: unknown }) => {
      mock.invokes.push({ name, body: opts?.body })
      return { data: { ok: true }, error: null }
    },
  },
  storage: {
    from: () => ({
      upload: async () => ({ data: { path: 'x' }, error: null }),
      createSignedUrl: async () => ({ data: { signedUrl: 'blob:x' }, error: null }),
    }),
  },
  auth: {
    getSession: async () => ({ data: { session: null } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
}
