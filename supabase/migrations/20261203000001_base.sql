-- T1 · Base de seguridad: roles de la app, staff, MFA obligatorio y helpers de RLS.
-- Regla: toda función nueva en public nace SIN execute para PUBLIC/anon/authenticated;
-- cada migración concede explícitamente lo que corresponda.

-- El execute de PUBLIC es global en Postgres: un revoke por esquema no lo quita, hacen falta los dos.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

create type public.app_role as enum ('ceo', 'admin', 'nicole');

create table public.staff (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null check (length(btrim(full_name)) between 1 and 120),
  role       public.app_role not null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- MFA: la sesión debe ser aal2 (TOTP verificado).
create function public.mfa_ok() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(auth.jwt() ->> 'aal' = 'aal2', false) $$;

-- Rol del usuario actual si está activo (null si no es staff o está inactivo).
create function public.my_role() returns public.app_role
language sql stable security definer set search_path = ''
as $$ select s.role from public.staff s where s.user_id = auth.uid() and s.active $$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$ select public.my_role() is not null and public.mfa_ok() $$;

-- ceo y admin: configuración (servicios, precios, inventario, sedes, profesionales).
create function public.can_manage() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role() in ('ceo', 'admin'), false) and public.mfa_ok() $$;

-- Solo CEO: usuarios/permisos y conexión con Meta.
create function public.is_ceo() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role() = 'ceo', false) and public.mfa_ok() $$;

revoke execute on function public.mfa_ok(), public.my_role(), public.is_staff(), public.can_manage(), public.is_ceo()
  from public, anon;
grant execute on function public.mfa_ok(), public.my_role(), public.is_staff(), public.can_manage(), public.is_ceo()
  to authenticated;

alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;
grant select on public.staff to authenticated;

-- Sin políticas de escritura: staff solo cambia por RPC de CEO (T7) o service role.
create policy staff_select on public.staff for select to authenticated using (public.is_staff());
