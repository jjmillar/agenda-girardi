-- S6 · Correo de la giftcard. La Edge Function gift-card-email llama a claim_gift_card_email con la sesión de
-- quien vende: solo el equipo, una vez por giftcard (si se pidió el envío al vender) y solo con los datos del
-- correo. Reenviar es solo del CEO. Si el envío falla, la función restaura la marca anterior con service role.
create function public.claim_gift_card_email(p_card uuid, p_resend boolean default false) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare out jsonb;
begin
  if not public.is_staff() then raise exception 'no autorizado' using errcode = '42501'; end if;
  if coalesce(p_resend, false) and not public.is_ceo() then raise exception 'no autorizado' using errcode = '42501'; end if;

  update public.gift_cards g
     set email_sent_at = now()
   where g.id = p_card and g.voided_at is null
     and coalesce(g.recipient_email, g.buyer_email) is not null
     and (coalesce(p_resend, false) or (g.send_email and g.email_sent_at is null))
  returning jsonb_build_object(
    'to', coalesce(g.recipient_email, g.buyer_email),
    'code', g.code, 'amount', g.amount, 'expires_on', g.expires_on::text,
    'buyer_name', g.buyer_name,
    'recipient_name', case when g.recipient_email is not null or g.recipient_name is not null then g.recipient_name end,
    'message', g.message,
    'policies', (select booking_policies from public.clinic_settings where id = 1)
  ) into out;
  return out;
end $$;
revoke execute on function public.claim_gift_card_email(uuid, boolean) from public, anon;
grant execute on function public.claim_gift_card_email(uuid, boolean) to authenticated;

create function public.release_gift_card_email(p_card uuid, p_prev timestamptz) returns void
language sql security definer set search_path = ''
as $$ update public.gift_cards set email_sent_at = p_prev where id = p_card $$;
revoke execute on function public.release_gift_card_email(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.release_gift_card_email(uuid, timestamptz) to service_role;
