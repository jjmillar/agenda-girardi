-- Canje de giftcards en la cita (S4, S5). La cita guarda qué giftcard la pagó y cuánto se aplicó;
-- el descuento ocurre solo al pasar a «completada» (con bloqueo de fila sobre la giftcard) y se devuelve
-- al saldo si la cita deja de estar completada. El ingreso de la cita es solo lo que no cubrió la giftcard,
-- porque la giftcard ya se contó como ingreso al venderla.

alter table public.appointments
  add column gift_card_id     uuid references public.gift_cards (id) on delete restrict,
  add column gift_card_amount integer not null default 0 check (gift_card_amount >= 0);
alter table public.appointments add constraint appointments_giftcard_pair
  check ((gift_card_id is null) = (gift_card_amount = 0));
create index appointments_gift_card on public.appointments (gift_card_id) where gift_card_id is not null;

-- Corre después de appointments_before_write (los before triggers van en orden alfabético).
create function public.appointments_giftcard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  was_done boolean := tg_op = 'UPDATE' and old.status = 'completada';
  is_done boolean := new.status = 'completada';
  card public.gift_cards;
begin
  -- Normaliza: sin giftcard no hay monto, y un monto 0 no ata una giftcard.
  if new.gift_card_id is null or coalesce(new.gift_card_amount, 0) <= 0 then
    new.gift_card_id := null;
    new.gift_card_amount := 0;
  end if;

  if tg_op = 'INSERT' then
    -- El canje se hace al completar una cita existente, no al crearla.
    new.gift_card_id := null;
    new.gift_card_amount := 0;
    return new;
  end if;

  if was_done and is_done then
    -- Ya canjeada: la giftcard y el monto no cambian mientras siga completada.
    new.gift_card_id := old.gift_card_id;
    new.gift_card_amount := old.gift_card_amount;
    return new;
  end if;

  if was_done and not is_done then
    -- Deshacer: el monto vuelve al saldo y queda en el historial.
    if old.gift_card_id is not null then
      update public.gift_cards set balance = balance + old.gift_card_amount where id = old.gift_card_id;
      insert into public.gift_card_movements (gift_card_id, kind, amount, appointment_id, note, created_by)
      values (old.gift_card_id, 'devolucion_saldo', old.gift_card_amount, new.id, 'La cita dejó de estar completada', auth.uid());
    end if;
    new.gift_card_id := null;
    new.gift_card_amount := 0;
    return new;
  end if;

  if not is_done then
    -- Sin completar no se reserva ni descuenta nada.
    new.gift_card_id := null;
    new.gift_card_amount := 0;
    return new;
  end if;

  -- Entra a «completada» con giftcard: valida y descuenta.
  if new.gift_card_id is not null then
    select * into card from public.gift_cards where id = new.gift_card_id for update;
    if not found then raise exception 'Giftcard no encontrada' using errcode = 'P0002'; end if;
    if card.voided_at is not null then raise exception 'La giftcard está anulada' using errcode = '23514'; end if;
    if card.expires_on < (now() at time zone 'America/Santiago')::date then
      raise exception 'La giftcard está vencida (venció el %)', to_char(card.expires_on, 'DD-MM-YYYY') using errcode = '23514';
    end if;
    if new.gift_card_amount > card.balance then
      raise exception 'La giftcard no tiene saldo suficiente (quedan $%)', card.balance using errcode = '23514';
    end if;
    if new.gift_card_amount > coalesce(new.price, 0) then
      raise exception 'El monto de la giftcard no puede superar el precio de la cita' using errcode = '23514';
    end if;
    update public.gift_cards set balance = balance - new.gift_card_amount where id = card.id;
    insert into public.gift_card_movements (gift_card_id, kind, amount, appointment_id, created_by)
    values (card.id, 'canje', new.gift_card_amount, new.id, auth.uid());
  end if;
  return new;
end $$;
create trigger appointments_giftcard before insert or update on public.appointments
  for each row execute function public.appointments_giftcard();

-- Ingreso de la cita = precio − lo cubierto por la giftcard. Si no queda nada por cobrar, no hay ingreso.
create or replace function public.appointments_income() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare was_done boolean := tg_op = 'UPDATE' and old.status = 'completada';
declare is_done boolean := new.status = 'completada';
declare net integer := greatest(coalesce(new.price, 0) - coalesce(new.gift_card_amount, 0), 0);
begin
  if is_done and net > 0 then
    if exists (select 1 from public.accounting_entries where appointment_id = new.id and voided_at is null) then
      update public.accounting_entries
         set amount = net, method = new.payment_method, sede_id = new.sede_id,
             occurred_on = (new.starts_at at time zone 'America/Santiago')::date
       where appointment_id = new.id and voided_at is null;
    else
      insert into public.accounting_entries (kind, amount, category, sede_id, occurred_on, method, note, source, appointment_id, created_by)
      values ('ingreso', net, 'Citas', new.sede_id, (new.starts_at at time zone 'America/Santiago')::date,
              new.payment_method, case when new.gift_card_amount > 0 then 'Cita completada (resto tras giftcard)' else 'Cita completada' end,
              'cita', new.id, auth.uid());
    end if;
  elsif is_done or was_done then
    update public.accounting_entries
       set voided_at = now(), voided_by = coalesce(auth.uid(), new.created_by),
           void_reason = case when is_done then 'La giftcard cubrió la cita' else 'La cita dejó de estar completada' end
     where appointment_id = new.id and voided_at is null;
  end if;
  return null;
end $$;
drop trigger appointments_income on public.appointments;
create trigger appointments_income after insert or update of status, payment_method, price, starts_at, sede_id, gift_card_amount on public.appointments
  for each row execute function public.appointments_income();
