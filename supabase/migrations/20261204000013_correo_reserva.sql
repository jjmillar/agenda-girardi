-- C4 · Correo de confirmación de reserva. La Edge Function booking-email llama a claim_booking_email con la
-- sesión de quien agenda: así solo el equipo puede pedirlo, una vez por cita (sin spam) y solo con los datos
-- necesarios. Si el envío falla, la función libera la marca con service role.
alter table public.appointments add column confirmation_email_at timestamptz;

create function public.claim_booking_email(p_appt uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare out jsonb;
begin
  if not public.is_staff() then raise exception 'no autorizado' using errcode = '42501'; end if;
  if not coalesce((select booking_email_enabled from public.clinic_settings where id = 1), false) then return null; end if;

  update public.appointments a
     set confirmation_email_at = now()
    from public.clients c
   where a.id = p_appt and c.id = a.client_id
     and a.confirmation_email_at is null and a.status in ('agendada', 'confirmada')
     and c.email is not null
  returning jsonb_build_object(
    'to', c.email, 'first_name', c.first_names,
    'service', (select s.name from public.services s where s.id = a.service_id),
    'duration_min', (select s.duration_min from public.services s where s.id = a.service_id),
    'professional', (select p.full_name from public.professionals p where p.id = a.professional_id),
    'sede', (select d.name from public.sedes d where d.id = a.sede_id),
    'address', (select d.address from public.sedes d where d.id = a.sede_id),
    'starts_at', a.starts_at,
    'policies', (select booking_policies from public.clinic_settings where id = 1)
  ) into out;
  return out;
end $$;
revoke execute on function public.claim_booking_email(uuid) from public, anon;
grant execute on function public.claim_booking_email(uuid) to authenticated;

create function public.release_booking_email(p_appt uuid) returns void
language sql security definer set search_path = ''
as $$ update public.appointments set confirmation_email_at = null where id = p_appt $$;
revoke execute on function public.release_booking_email(uuid) from public, anon, authenticated;
grant execute on function public.release_booking_email(uuid) to service_role;

-- La marca de enviado solo la tocan estas funciones (dueño) o el servidor: una escritura directa del equipo
-- no puede borrarla (reenvíos en masa) ni falsearla.
create function public.appointments_guard_email_mark() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.confirmation_email_at := case when tg_op = 'UPDATE' then old.confirmation_email_at else null end;
  end if;
  return new;
end $$;
create trigger appointments_guard_email_mark before insert or update on public.appointments
  for each row execute function public.appointments_guard_email_mark();
