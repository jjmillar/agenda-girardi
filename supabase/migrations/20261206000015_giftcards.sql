-- Giftcards (S1–S4, S7): saldo en pesos que se vende, se entrega y se canjea en citas.
-- Decisiones del usuario (2026-12-06): monto con saldo, vigencia de 12 meses, ingreso al venderla,
-- entrega por correo e imprimible. Todo el equipo vende; solo el CEO anula y extiende.
-- Nadie escribe las tablas directo: venta, canje, anulación y extensión pasan por funciones que validan,
-- dejan historial y mueven Contabilidad en la misma transacción.

create extension if not exists pgcrypto with schema extensions;

create table public.gift_cards (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique check (code ~ '^GG-[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  amount          integer not null check (amount between 5000 and 2000000),     -- CLP
  balance         integer not null,
  buyer_client_id uuid references public.clients (id) on delete set null,
  buyer_name      text not null check (length(buyer_name) between 1 and 120),
  buyer_phone     text check (length(buyer_phone) <= 30),
  buyer_email     text check (length(buyer_email) <= 254),
  recipient_name  text check (length(recipient_name) <= 120),
  recipient_email text check (length(recipient_email) <= 254),
  message         text check (length(message) <= 300),
  sede_id         uuid references public.sedes (id) on delete restrict,
  payment_method  text not null check (payment_method in ('efectivo', 'debito', 'credito', 'transferencia', 'otro')),
  sold_on         date not null,
  expires_on      date not null,
  send_email      boolean not null default false,
  email_sent_at   timestamptz,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  voided_at       timestamptz,
  voided_by       uuid references auth.users (id) on delete set null,
  void_reason     text check (length(void_reason) <= 300),
  check (balance between 0 and amount),
  check (expires_on > sold_on),
  check ((voided_at is null) = (voided_by is null))
);
create index gift_cards_recent on public.gift_cards (created_at desc);
create index gift_cards_buyer on public.gift_cards (buyer_client_id);

-- Historial append-only: cada venta, canje, devolución de saldo, extensión y anulación, con autor y fecha.
create table public.gift_card_movements (
  id             uuid primary key default gen_random_uuid(),
  gift_card_id   uuid not null references public.gift_cards (id) on delete restrict,
  kind           text not null check (kind in ('venta', 'canje', 'devolucion_saldo', 'extension', 'anulacion')),
  amount         integer not null default 0 check (amount >= 0),
  appointment_id uuid references public.appointments (id) on delete set null,
  note           text check (length(note) <= 300),
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index gift_card_movements_card on public.gift_card_movements (gift_card_id, created_at desc);

-- Contabilidad: la venta es un ingreso «Giftcards» con origen giftcard (uno vigente por giftcard).
alter table public.accounting_entries
  add column gift_card_id uuid references public.gift_cards (id) on delete restrict;
alter table public.accounting_entries drop constraint accounting_entries_check;
alter table public.accounting_entries add constraint accounting_entries_category_check check (
  (kind = 'ingreso' and category in ('Citas', 'Venta de productos', 'Giftcards', 'Otros ingresos'))
  or (kind = 'egreso' and category in ('Arriendo', 'Insumos', 'Sueldos y honorarios', 'Publicidad',
                                       'Servicios básicos', 'Comisiones y bancos', 'Impuestos', 'Devoluciones', 'Otros gastos'))
);
alter table public.accounting_entries drop constraint accounting_entries_source_check;
alter table public.accounting_entries add constraint accounting_entries_source_check
  check (source in ('manual', 'cita', 'devolucion', 'giftcard'));
alter table public.accounting_entries add constraint accounting_entries_giftcard_check
  check ((source = 'giftcard') = (gift_card_id is not null));
create unique index accounting_entries_one_per_giftcard on public.accounting_entries (gift_card_id)
  where gift_card_id is not null and voided_at is null;

-- El ingreso de una giftcard sigue a la giftcard: no se anula a mano.
create or replace function public.void_accounting_entry(p_entry uuid, p_reason text) returns void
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
  if e.source = 'giftcard' then raise exception 'Este ingreso se anula desde la giftcard' using errcode = '23514'; end if;
  update public.accounting_entries
     set voided_at = now(), voided_by = auth.uid(), void_reason = nullif(left(btrim(p_reason), 300), '')
   where id = p_entry;
end $$;

-- Código GG-XXXX-XXXX con azar criptográfico y sin caracteres ambiguos (sin I, L, O, 0, 1).
create function public.gift_card_code() returns text
language plpgsql volatile set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  s text := '';
begin
  for i in 0..7 loop
    s := s || substr(alphabet, 1 + (get_byte(bytes, i) % length(alphabet)), 1);
  end loop;
  return 'GG-' || substr(s, 1, 4) || '-' || substr(s, 5, 4);
end $$;
revoke execute on function public.gift_card_code() from public, anon, authenticated;

create function public.sell_gift_card(
  p_amount integer, p_buyer_client uuid, p_buyer_name text, p_buyer_phone text, p_buyer_email text,
  p_recipient_name text, p_recipient_email text, p_message text, p_sede uuid, p_method text, p_send_email boolean
) returns public.gift_cards
language plpgsql security definer set search_path = ''
as $$
declare
  c public.clients;
  today date := (now() at time zone 'America/Santiago')::date;
  card public.gift_cards;
  name text := nullif(btrim(p_buyer_name), '');
  phone text := nullif(btrim(p_buyer_phone), '');
  email text := lower(nullif(btrim(p_buyer_email), ''));
  r_email text := lower(nullif(btrim(p_recipient_email), ''));
begin
  if not public.is_staff() then raise exception 'no autorizado' using errcode = '42501'; end if;
  if p_amount is null or p_amount not between 5000 and 2000000 then
    raise exception 'El monto debe estar entre $5.000 y $2.000.000' using errcode = '23514';
  end if;
  if p_method is null or p_method not in ('efectivo', 'debito', 'credito', 'transferencia', 'otro') then
    raise exception 'Elige un medio de pago válido' using errcode = '23514';
  end if;
  if p_buyer_client is not null then
    select * into c from public.clients where id = p_buyer_client;
    if not found then raise exception 'Cliente no encontrado' using errcode = 'P0002'; end if;
    name := coalesce(name, nullif(btrim(concat_ws(' ', c.first_names, c.last_name_p, c.last_name_m)), ''));
    phone := coalesce(phone, c.phone);
    email := coalesce(email, lower(c.email));
  end if;
  if name is null then raise exception 'Escribe quién compra la giftcard' using errcode = '23514'; end if;
  if (email is not null and position('@' in email) < 2) or (r_email is not null and position('@' in r_email) < 2) then
    raise exception 'Revisa el correo' using errcode = '23514';
  end if;

  for attempt in 1..5 loop
    begin
      insert into public.gift_cards (code, amount, balance, buyer_client_id, buyer_name, buyer_phone, buyer_email,
                                     recipient_name, recipient_email, message, sede_id, payment_method,
                                     sold_on, expires_on, send_email, created_by)
      values (public.gift_card_code(), p_amount, p_amount, p_buyer_client, left(name, 120), left(phone, 30), left(email, 254),
              left(nullif(btrim(p_recipient_name), ''), 120), left(r_email, 254), left(nullif(btrim(p_message), ''), 300),
              p_sede, p_method, today, (today + interval '12 months')::date, coalesce(p_send_email, false), auth.uid())
      returning * into card;
      exit;
    exception when unique_violation then
      if attempt = 5 then raise; end if;
    end;
  end loop;

  insert into public.gift_card_movements (gift_card_id, kind, amount, created_by)
  values (card.id, 'venta', card.amount, auth.uid());
  insert into public.accounting_entries (kind, amount, category, sede_id, occurred_on, method, note, source, gift_card_id, created_by)
  values ('ingreso', card.amount, 'Giftcards', card.sede_id, card.sold_on, card.payment_method,
          'Venta de giftcard ' || card.code, 'giftcard', card.id, auth.uid());
  return card;
end $$;
revoke execute on function public.sell_gift_card(integer, uuid, text, text, text, text, text, text, uuid, text, boolean) from public, anon;
grant execute on function public.sell_gift_card(integer, uuid, text, text, text, text, text, text, uuid, text, boolean) to authenticated;

-- S7: el CEO anula una giftcard sin canjes; su ingreso se anula con ella.
create function public.void_gift_card(p_card uuid, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare card public.gift_cards;
declare reason text := left(nullif(btrim(p_reason), ''), 300);
begin
  if not public.is_ceo() then raise exception 'no autorizado' using errcode = '42501'; end if;
  if reason is null then raise exception 'Escribe el motivo de la anulación' using errcode = '23514'; end if;
  select * into card from public.gift_cards where id = p_card for update;
  if not found then raise exception 'Giftcard no encontrada' using errcode = 'P0002'; end if;
  if card.voided_at is not null then raise exception 'La giftcard ya está anulada' using errcode = '23514'; end if;
  if card.balance < card.amount then
    raise exception 'La giftcard ya tiene canjes: no se puede anular' using errcode = '23514';
  end if;
  update public.gift_cards set voided_at = now(), voided_by = auth.uid(), void_reason = reason, balance = 0 where id = p_card;
  insert into public.gift_card_movements (gift_card_id, kind, amount, note, created_by)
  values (p_card, 'anulacion', card.balance, reason, auth.uid());
  update public.accounting_entries
     set voided_at = now(), voided_by = auth.uid(), void_reason = left('Giftcard anulada: ' || reason, 300)
   where gift_card_id = p_card and voided_at is null;
end $$;
revoke execute on function public.void_gift_card(uuid, text) from public, anon;
grant execute on function public.void_gift_card(uuid, text) to authenticated;

-- S2/S7: el CEO extiende el vencimiento, con motivo.
create function public.extend_gift_card(p_card uuid, p_expires date, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare card public.gift_cards;
declare reason text := left(nullif(btrim(p_reason), ''), 250);
begin
  if not public.is_ceo() then raise exception 'no autorizado' using errcode = '42501'; end if;
  if reason is null then raise exception 'Escribe el motivo de la extensión' using errcode = '23514'; end if;
  select * into card from public.gift_cards where id = p_card for update;
  if not found then raise exception 'Giftcard no encontrada' using errcode = 'P0002'; end if;
  if card.voided_at is not null then raise exception 'La giftcard está anulada' using errcode = '23514'; end if;
  if p_expires is null or p_expires <= card.expires_on or p_expires <= (now() at time zone 'America/Santiago')::date then
    raise exception 'La nueva fecha debe ser posterior al vencimiento actual y a hoy' using errcode = '23514';
  end if;
  update public.gift_cards set expires_on = p_expires where id = p_card;
  insert into public.gift_card_movements (gift_card_id, kind, amount, note, created_by)
  values (p_card, 'extension', 0, left('Hasta el ' || to_char(p_expires, 'DD-MM-YYYY') || ': ' || reason, 300), auth.uid());
end $$;
revoke execute on function public.extend_gift_card(uuid, date, text) from public, anon;
grant execute on function public.extend_gift_card(uuid, date, text) to authenticated;

-- Lectura para todo el equipo (para vender, entregar y canjear); escritura solo por las funciones de arriba.
revoke all on public.gift_cards, public.gift_card_movements from anon;
revoke insert, update, delete, truncate on public.gift_cards, public.gift_card_movements from authenticated;
alter table public.gift_cards enable row level security;
alter table public.gift_card_movements enable row level security;
create policy gift_cards_read on public.gift_cards for select to authenticated using (public.is_staff());
create policy gift_card_movements_read on public.gift_card_movements for select to authenticated using (public.is_staff());
