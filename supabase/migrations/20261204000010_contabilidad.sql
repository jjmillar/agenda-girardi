-- C2 · Contabilidad: ingresos y gastos. Solo CEO y Owner (decisión del usuario, 2026-12-04).
-- Nada se borra ni se edita: un movimiento manual equivocado se anula con motivo.
-- Las citas completadas suman su ingreso solas; si dejan de estar completadas, ese ingreso se anula.

create function public.can_accounting() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.my_role() in ('ceo', 'owner'), false) and public.mfa_ok() $$;
revoke execute on function public.can_accounting() from public, anon;
grant execute on function public.can_accounting() to authenticated;

alter table public.appointments
  add column payment_method text check (payment_method in ('efectivo', 'debito', 'credito', 'transferencia', 'otro'));

create table public.accounting_entries (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null check (kind in ('ingreso', 'egreso')),
  amount         integer not null check (amount > 0 and amount <= 1000000000),   -- CLP
  category       text not null,
  sede_id        uuid references public.sedes (id) on delete restrict,
  occurred_on    date not null default current_date,
  method         text check (method in ('efectivo', 'debito', 'credito', 'transferencia', 'otro')),
  note           text check (length(note) <= 500),
  source         text not null default 'manual' check (source in ('manual', 'cita', 'devolucion')),
  appointment_id uuid references public.appointments (id) on delete restrict,
  refund_id      uuid,                                                           -- FK en la migración de devoluciones
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  voided_at      timestamptz,
  voided_by      uuid references auth.users (id) on delete set null,
  void_reason    text check (length(void_reason) <= 300),
  check (
    (kind = 'ingreso' and category in ('Citas', 'Venta de productos', 'Otros ingresos'))
    or (kind = 'egreso' and category in ('Arriendo', 'Insumos', 'Sueldos y honorarios', 'Publicidad',
                                         'Servicios básicos', 'Comisiones y bancos', 'Impuestos', 'Devoluciones', 'Otros gastos'))
  ),
  check ((source = 'cita') = (appointment_id is not null)),
  check ((source = 'devolucion') = (refund_id is not null)),
  check ((voided_at is null) = (voided_by is null))
);
create index accounting_entries_month on public.accounting_entries (occurred_on);
-- Una cita tiene a lo más un ingreso vigente.
create unique index accounting_entries_one_per_appt on public.accounting_entries (appointment_id)
  where appointment_id is not null and voided_at is null;

-- Quién lo creó lo fija la base; un movimiento nunca nace anulado.
create function public.accounting_entries_before_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.created_by := coalesce(auth.uid(), new.created_by);
  new.created_at := now();
  new.voided_at := null; new.voided_by := null; new.void_reason := null;
  return new;
end $$;
create trigger accounting_entries_before_insert before insert on public.accounting_entries
  for each row execute function public.accounting_entries_before_insert();

-- Anular un movimiento manual (los de citas y devoluciones siguen a su origen).
create function public.void_accounting_entry(p_entry uuid, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare e public.accounting_entries;
begin
  if not public.can_accounting() then raise exception 'no autorizado' using errcode = '42501'; end if;
  select * into e from public.accounting_entries where id = p_entry for update;
  if not found then raise exception 'movimiento no encontrado' using errcode = 'P0002'; end if;
  if e.voided_at is not null then raise exception 'El movimiento ya está anulado' using errcode = '23514'; end if;
  if e.source = 'cita' then raise exception 'Este ingreso se anula desde la cita' using errcode = '23514'; end if;
  if e.source = 'devolucion' then raise exception 'Este gasto se anula desde la devolución' using errcode = '23514'; end if;
  update public.accounting_entries
     set voided_at = now(), voided_by = auth.uid(), void_reason = nullif(left(btrim(p_reason), 300), '')
   where id = p_entry;
end $$;
revoke execute on function public.void_accounting_entry(uuid, text) from public, anon;
grant execute on function public.void_accounting_entry(uuid, text) to authenticated;

-- Ingreso automático por cita completada.
create function public.appointments_income() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare was_done boolean := tg_op = 'UPDATE' and old.status = 'completada';
declare is_done boolean := new.status = 'completada';
begin
  if is_done then
    if exists (select 1 from public.accounting_entries where appointment_id = new.id and voided_at is null) then
      update public.accounting_entries
         set amount = new.price, method = new.payment_method, sede_id = new.sede_id,
             occurred_on = (new.starts_at at time zone 'America/Santiago')::date
       where appointment_id = new.id and voided_at is null and new.price > 0;
    elsif new.price > 0 then
      insert into public.accounting_entries (kind, amount, category, sede_id, occurred_on, method, note, source, appointment_id, created_by)
      values ('ingreso', new.price, 'Citas', new.sede_id, (new.starts_at at time zone 'America/Santiago')::date,
              new.payment_method, 'Cita completada', 'cita', new.id, auth.uid());
    end if;
  elsif was_done then
    update public.accounting_entries
       set voided_at = now(), voided_by = coalesce(auth.uid(), new.created_by), void_reason = 'La cita dejó de estar completada'
     where appointment_id = new.id and voided_at is null;
  end if;
  return null;
end $$;
create trigger appointments_income after insert or update of status, payment_method, price, starts_at, sede_id on public.appointments
  for each row execute function public.appointments_income();

revoke all on public.accounting_entries from anon;
revoke update, delete, truncate on public.accounting_entries from authenticated;
alter table public.accounting_entries enable row level security;
create policy accounting_entries_read on public.accounting_entries for select to authenticated using (public.can_accounting());
create policy accounting_entries_insert on public.accounting_entries for insert to authenticated
  with check (public.can_accounting() and source = 'manual' and appointment_id is null and refund_id is null);
