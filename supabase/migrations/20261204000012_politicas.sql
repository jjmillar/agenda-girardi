-- C4 · Configuración de la clínica: políticas de reserva que van en el correo de confirmación al cliente.
-- Una sola fila. El equipo la lee; solo el CEO la edita.
create table public.clinic_settings (
  id                    smallint primary key default 1 check (id = 1),
  booking_policies      text check (length(booking_policies) <= 8000),
  booking_email_enabled boolean not null default true,
  updated_by            uuid references auth.users (id) on delete set null,
  updated_at            timestamptz not null default now()
);
insert into public.clinic_settings (id) values (1);

create function public.clinic_settings_before_update() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.id := 1;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  return new;
end $$;
create trigger clinic_settings_before_update before update on public.clinic_settings
  for each row execute function public.clinic_settings_before_update();

revoke all on public.clinic_settings from anon;
revoke insert, delete, truncate on public.clinic_settings from authenticated;
alter table public.clinic_settings enable row level security;
create policy clinic_settings_read on public.clinic_settings for select to authenticated using (public.is_staff());
create policy clinic_settings_update on public.clinic_settings for update to authenticated
  using (public.is_ceo()) with check (public.is_ceo());
