-- C3 · Devoluciones. Cualquiera del equipo abre un caso y agrega notas; todos lo ven (admin incluido).
-- Solo el CEO decide si corresponde y lo marca pagado; al pagarse se resta en Contabilidad.
-- Estado, decisión, pago y autor nunca se escriben directo: los fija la base o las RPC del CEO.

create table public.refunds (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid references public.clients (id) on delete set null,
  appointment_id uuid references public.appointments (id) on delete set null,
  sede_id        uuid references public.sedes (id) on delete restrict,
  contact_name   text not null check (length(btrim(contact_name)) between 1 and 120),
  contact_phone  text check (length(contact_phone) <= 30),
  contact_email  text check (length(contact_email) <= 254),
  amount         integer not null check (amount > 0 and amount <= 100000000),   -- CLP
  reason         text not null check (length(btrim(reason)) between 1 and 1000),  -- por qué la solicita
  details        text check (length(details) <= 4000),
  status         text not null default 'pendiente' check (status in ('pendiente', 'aprobada', 'rechazada', 'pagada')),
  decision_note  text check (length(decision_note) <= 1000),                      -- evaluación del CEO: si corresponde
  decided_by     uuid references auth.users (id) on delete set null,
  decided_at     timestamptz,
  paid_on        date,
  paid_method    text check (paid_method in ('efectivo', 'debito', 'credito', 'transferencia', 'otro')),
  paid_by        uuid references auth.users (id) on delete set null,
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index refunds_recent on public.refunds (created_at desc);

alter table public.accounting_entries
  add constraint accounting_entries_refund_fk foreign key (refund_id) references public.refunds (id) on delete restrict;
create unique index accounting_entries_one_per_refund on public.accounting_entries (refund_id)
  where refund_id is not null and voided_at is null;

create function public.refunds_before_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'pendiente';
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
    new.decision_note := null; new.decided_by := null; new.decided_at := null;
    new.paid_on := null; new.paid_method := null; new.paid_by := null;
  else
    new.created_by := old.created_by; new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger refunds_before_write before insert or update on public.refunds
  for each row execute function public.refunds_before_write();

-- Notas de seguimiento: append-only.
create table public.refund_notes (
  id         uuid primary key default gen_random_uuid(),
  refund_id  uuid not null references public.refunds (id) on delete cascade,
  body       text not null check (length(btrim(body)) between 1 and 2000),
  author     uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index refund_notes_case on public.refund_notes (refund_id, created_at);

create function public.refund_notes_before_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.author := coalesce(auth.uid(), new.author);
  new.created_at := now();
  return new;
end $$;
create trigger refund_notes_before_insert before insert on public.refund_notes
  for each row execute function public.refund_notes_before_insert();

-- Decisión del CEO: corresponde (aprobada) o no (rechazada), con su evaluación.
create function public.decide_refund(p_refund uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
declare r public.refunds;
begin
  if not public.is_ceo() then raise exception 'no autorizado' using errcode = '42501'; end if;
  select * into r from public.refunds where id = p_refund for update;
  if not found then raise exception 'caso no encontrado' using errcode = 'P0002'; end if;
  if r.status <> 'pendiente' then raise exception 'Solo se decide un caso pendiente' using errcode = '23514'; end if;
  update public.refunds
     set status = case when p_approve then 'aprobada' else 'rechazada' end,
         decision_note = nullif(left(btrim(p_note), 1000), ''), decided_by = auth.uid(), decided_at = now()
   where id = p_refund;
end $$;

-- Pago (solo CEO, solo si está aprobada): registra el gasto en Contabilidad.
create function public.mark_refund_paid(p_refund uuid, p_method text, p_paid_on date) returns void
language plpgsql security definer set search_path = ''
as $$
declare r public.refunds;
begin
  if not public.is_ceo() then raise exception 'no autorizado' using errcode = '42501'; end if;
  select * into r from public.refunds where id = p_refund for update;
  if not found then raise exception 'caso no encontrado' using errcode = 'P0002'; end if;
  if r.status <> 'aprobada' then raise exception 'Solo se paga una devolución aprobada' using errcode = '23514'; end if;
  update public.refunds
     set status = 'pagada', paid_method = p_method, paid_on = coalesce(p_paid_on, current_date), paid_by = auth.uid()
   where id = p_refund;
  insert into public.accounting_entries (kind, amount, category, sede_id, occurred_on, method, note, source, refund_id, created_by)
  values ('egreso', r.amount, 'Devoluciones', r.sede_id, coalesce(p_paid_on, current_date), p_method,
          left('Devolución a ' || r.contact_name, 500), 'devolucion', r.id, auth.uid());
end $$;

revoke execute on function public.decide_refund(uuid, boolean, text), public.mark_refund_paid(uuid, text, date) from public, anon;
grant execute on function public.decide_refund(uuid, boolean, text), public.mark_refund_paid(uuid, text, date) to authenticated;

-- Privilegios: el equipo inserta y corrige solo los datos del caso (columnas), mientras está pendiente.
revoke all on public.refunds, public.refund_notes from anon;
revoke update, delete, truncate on public.refunds from authenticated;
grant update (client_id, appointment_id, sede_id, contact_name, contact_phone, contact_email, amount, reason, details)
  on public.refunds to authenticated;
revoke update, delete, truncate on public.refund_notes from authenticated;

alter table public.refunds enable row level security;
alter table public.refund_notes enable row level security;
create policy refunds_read on public.refunds for select to authenticated using (public.is_staff());
create policy refunds_insert on public.refunds for insert to authenticated with check (public.is_staff());
create policy refunds_update on public.refunds for update to authenticated
  using (public.is_staff() and status = 'pendiente') with check (public.is_staff() and status = 'pendiente');
create policy refund_notes_read on public.refund_notes for select to authenticated using (public.is_staff());
create policy refund_notes_insert on public.refund_notes for insert to authenticated with check (public.is_staff());
