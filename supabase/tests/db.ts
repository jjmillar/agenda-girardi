// Arnés de tests de base de datos: PGlite en memoria que imita lo que Supabase trae de fábrica
// (roles, esquema auth, storage y privilegios por defecto). Lo simulado vive SOLO aquí, nunca en migraciones.
import { PGlite, type Transaction } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import fs from 'node:fs'
import path from 'node:path'

const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(auth.jwt()->>'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as
  $$ select auth.jwt()->>'role' $$;

create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  owner uuid,
  created_at timestamptz default now()
);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;

create publication supabase_realtime;

grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
-- Supabase concede por defecto todo en public a estos roles; la seguridad real la dan RLS y los revoke.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`

export type Role = 'ceo' | 'admin' | 'nicole'
export type Aal = 'aal1' | 'aal2'

export interface Session {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
}

export interface TestDb {
  /** Superusuario (como el SQL editor): sin RLS. */
  admin: Session
  anon(): Session
  as(userId: string, aal?: Aal): Session
  service(): Session
  createUser(email?: string): Promise<string>
  addStaff(role: Role, opts?: { active?: boolean; name?: string }): Promise<string>
  close(): Promise<void>
}

function session(db: PGlite, role: string | null, claims: object): Session {
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      return db.transaction(async (tx: Transaction) => {
        if (role) {
          await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
          await tx.exec(`set local role ${role}`)
        }
        const r = await tx.query<T>(sql, params)
        return r.rows
      })
    },
  }
}

export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite({ extensions: { btree_gist, pgcrypto } })
  await db.exec(SUPABASE_STUB)

  const dir = path.resolve(process.cwd(), 'supabase/migrations')
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'))
  }

  const admin = session(db, null, {})
  let n = 0

  return {
    admin,
    anon: () => session(db, 'anon', { role: 'anon' }),
    as: (userId, aal = 'aal2') => session(db, 'authenticated', { sub: userId, role: 'authenticated', aal }),
    service: () => session(db, 'service_role', { role: 'service_role' }),
    async createUser(email) {
      const rows = await admin.query<{ id: string }>(
        'insert into auth.users (email) values ($1) returning id',
        [email ?? `qa-${++n}@example.com`],
      )
      return rows[0].id
    },
    async addStaff(role, opts = {}) {
      const id = await this.createUser()
      await admin.query('insert into public.staff (user_id, full_name, role, active) values ($1, $2, $3, $4)', [
        id,
        opts.name ?? `QA ${role}`,
        role,
        opts.active ?? true,
      ])
      return id
    },
    close: () => db.close(),
  }
}
