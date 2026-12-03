-- T7 · Gestión de usuarios: solo el CEO cambia roles y activa/desactiva; todo queda en audit_log.
-- Las invitaciones las hace la Edge Function invite-staff (service role) vía register_invited_staff.

create table public.audit_log (
  id     bigint generated always as identity primary key,
  actor  uuid,
  action text not null check (length(action) <= 60),
  target uuid,
  detail jsonb,
  at     timestamptz not null default clock_timestamp()
);
create index audit_log_at on public.audit_log (at desc);

revoke all on public.audit_log from anon;
revoke insert, update, delete, truncate on public.audit_log from authenticated;
alter table public.audit_log enable row level security;
create policy audit_log_read on public.audit_log for select to authenticated using (public.is_ceo());

create function public.audit(p_actor uuid, p_action text, p_target uuid, p_detail jsonb) returns void
language sql security definer set search_path = ''
as $$ insert into public.audit_log (actor, action, target, detail) values (p_actor, p_action, p_target, p_detail) $$;
revoke execute on function public.audit(uuid, text, uuid, jsonb) from public, anon, authenticated;

create function public.staff_guard(p_user uuid) returns public.staff
language plpgsql security definer set search_path = ''
as $$
declare s public.staff;
begin
  if not public.is_ceo() then raise exception 'no autorizado' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'No puedes cambiar tu propio usuario' using errcode = '42501'; end if;
  select * into s from public.staff where user_id = p_user for update;
  if not found then raise exception 'usuario no existe' using errcode = 'P0002'; end if;
  return s;
end $$;
revoke execute on function public.staff_guard(uuid) from public, anon, authenticated;

create function public.ensure_active_ceo() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.staff where role = 'ceo' and active) then
    raise exception 'Debe quedar al menos un CEO activo' using errcode = '23514';
  end if;
end $$;
revoke execute on function public.ensure_active_ceo() from public, anon, authenticated;

create function public.set_staff_role(p_user uuid, p_role public.app_role) returns void
language plpgsql security definer set search_path = ''
as $$
declare s public.staff := public.staff_guard(p_user);
begin
  if s.role = p_role then return; end if;
  update public.staff set role = p_role where user_id = p_user;
  perform public.ensure_active_ceo();
  perform public.audit(auth.uid(), 'staff.role', p_user, jsonb_build_object('from', s.role, 'to', p_role));
end $$;

create function public.set_staff_active(p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare s public.staff := public.staff_guard(p_user);
begin
  if s.active = p_active then return; end if;
  update public.staff set active = p_active where user_id = p_user;
  perform public.ensure_active_ceo();
  perform public.audit(auth.uid(), case when p_active then 'staff.activate' else 'staff.deactivate' end, p_user, null);
end $$;

revoke execute on function public.set_staff_role(uuid, public.app_role), public.set_staff_active(uuid, boolean) from public, anon;
grant execute on function public.set_staff_role(uuid, public.app_role), public.set_staff_active(uuid, boolean) to authenticated;

create function public.register_invited_staff(p_actor uuid, p_user uuid, p_name text, p_role public.app_role) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_role = 'ceo' then raise exception 'Solo se invita como admin o nicole' using errcode = '22023'; end if;
  insert into public.staff (user_id, full_name, role) values (p_user, btrim(p_name), p_role);
  perform public.audit(p_actor, 'staff.invite', p_user, jsonb_build_object('role', p_role));
end $$;
revoke execute on function public.register_invited_staff(uuid, uuid, text, public.app_role) from public, anon, authenticated;
grant execute on function public.register_invited_staff(uuid, uuid, text, public.app_role) to service_role;
