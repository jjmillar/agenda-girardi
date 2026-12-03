-- T4 · Citas: estados, anti-choque por profesional (en la base de datos) y consumo de inventario al completar.

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create table public.appointments (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null references public.clients (id) on delete restrict,
  service_id      uuid not null references public.services (id) on delete restrict,
  professional_id uuid not null references public.professionals (id) on delete restrict,
  sede_id         uuid not null references public.sedes (id) on delete restrict,
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  status          text not null default 'agendada'
                  check (status in ('agendada', 'confirmada', 'completada', 'no_asistio', 'anulada')),
  price           integer not null check (price >= 0),
  notes           text check (length(notes) <= 1000),
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '12 hours'),
  -- Un profesional no puede tener dos citas vigentes que se crucen ([inicio, fin) permite citas seguidas).
  constraint appointments_no_overlap exclude using gist (
    professional_id with =, tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status not in ('anulada', 'no_asistio'))
);
create index appointments_day on public.appointments (starts_at);
create index appointments_client on public.appointments (client_id, starts_at desc);

alter table public.inventory_movements
  add constraint inventory_movements_appointment_fk foreign key (appointment_id) references public.appointments (id) on delete restrict;
alter table public.clinical_notes
  add constraint clinical_notes_appointment_fk foreign key (appointment_id) references public.appointments (id) on delete restrict;
create index inventory_movements_appointment on public.inventory_movements (appointment_id) where appointment_id is not null;

-- Defaults y validaciones antes de escribir.
create function public.appointments_before_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare dur int; svc_price int;
begin
  if tg_op = 'INSERT' or new.service_id is distinct from old.service_id or new.starts_at is distinct from old.starts_at then
    select duration_min, price into dur, svc_price from public.services where id = new.service_id;
    if tg_op = 'INSERT' and new.ends_at is null or tg_op = 'UPDATE' and new.ends_at is not distinct from old.ends_at then
      new.ends_at := new.starts_at + make_interval(mins => dur);
    end if;
    if tg_op = 'INSERT' and new.price is null then new.price := svc_price; end if;
  end if;

  if exists (select 1 from public.professional_sedes where professional_id = new.professional_id)
     and not exists (select 1 from public.professional_sedes where professional_id = new.professional_id and sede_id = new.sede_id) then
    raise exception 'El profesional no atiende en esa sede' using errcode = '23514';
  end if;

  new.updated_at := now();
  if tg_op = 'INSERT' then new.created_by := auth.uid(); new.created_at := now();
  else new.created_by := old.created_by; new.created_at := old.created_at; end if;
  return new;
end $$;
create trigger appointments_before_write before insert or update on public.appointments
  for each row execute function public.appointments_before_write();

-- Consumo de insumos: al entrar a 'completada' descuenta (si no hay consumo neto vigente);
-- al salir de 'completada' devuelve exactamente lo consumido. Idempotente.
create function public.appointments_consumption() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare was_done boolean := tg_op = 'UPDATE' and old.status = 'completada';
declare is_done boolean := new.status = 'completada';
begin
  if is_done and not was_done then
    if not exists (
      select 1 from public.inventory_movements where appointment_id = new.id
      group by item_id having sum(delta) <> 0
    ) then
      insert into public.inventory_movements (item_id, sede_id, delta, reason, note, appointment_id)
      select si.item_id, new.sede_id, -si.quantity, 'consumo', 'Cita completada', new.id
      from public.service_items si where si.service_id = new.service_id;
    end if;
  elsif was_done and not is_done then
    insert into public.inventory_movements (item_id, sede_id, delta, reason, note, appointment_id)
    select m.item_id, m.sede_id, -sum(m.delta), 'consumo', 'Reversa: cita ya no está completada', new.id
    from public.inventory_movements m where m.appointment_id = new.id
    group by m.item_id, m.sede_id having sum(m.delta) <> 0;
  end if;
  return null;
end $$;
create trigger appointments_consumption after insert or update of status on public.appointments
  for each row execute function public.appointments_consumption();

revoke all on public.appointments from anon;
revoke delete, truncate on public.appointments from authenticated;
alter table public.appointments enable row level security;
create policy appointments_read on public.appointments for select to authenticated using (public.is_staff());
create policy appointments_insert on public.appointments for insert to authenticated with check (public.is_staff());
create policy appointments_update on public.appointments for update to authenticated using (public.is_staff()) with check (public.is_staff());
