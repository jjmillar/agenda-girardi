-- T3 · Clientes y ficha clínica (datos de salud sensibles: Ley 20.584 / Ley 21.719).
-- Clientes: staff lee/crea/edita, nadie borra.
-- Ficha y evoluciones: sin acceso directo a tablas; solo por RPC security definer que exige staff + MFA y deja registro.
-- Evoluciones append-only. Archivos en bucket privado 'fichas'.

-- RUT chileno -------------------------------------------------------------
create function public.rut_normalizar(r text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when r is null then null
    when upper(regexp_replace(r, '[^0-9kK]', '', 'g')) ~ '^[0-9]{2,9}[0-9K]$' then
      ltrim(left(upper(regexp_replace(r, '[^0-9kK]', '', 'g')), -1), '0') || '-' ||
      right(upper(regexp_replace(r, '[^0-9kK]', '', 'g')), 1)
    else r
  end
$$;

create function public.rut_valido(r text) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  n text := public.rut_normalizar(r);
  body text; dv text; s int := 0; m int := 2; i int; calc text;
begin
  if n is null or n !~ '^[1-9][0-9]{0,8}-[0-9K]$' then return false; end if;
  body := split_part(n, '-', 1);
  dv := split_part(n, '-', 2);
  for i in reverse length(body)..1 loop
    s := s + substr(body, i, 1)::int * m;
    m := case when m = 7 then 2 else m + 1 end;
  end loop;
  calc := case 11 - (s % 11) when 11 then '0' when 10 then 'K' else (11 - (s % 11))::text end;
  return calc = dv;
end $$;

revoke execute on function public.rut_normalizar(text), public.rut_valido(text) from public, anon;
grant execute on function public.rut_normalizar(text), public.rut_valido(text) to authenticated;

-- Clientes ----------------------------------------------------------------
create table public.clients (
  id                uuid primary key default gen_random_uuid(),
  first_names       text not null check (length(btrim(first_names)) between 1 and 80),
  last_name_p       text check (length(last_name_p) <= 60),
  last_name_m       text check (length(last_name_m) <= 60),
  rut               text unique check (rut is null or public.rut_valido(rut)),
  birth_date        date check (birth_date between '1900-01-01' and current_date),
  sex               text check (sex in ('F', 'M', 'X')),
  phone             text check (length(phone) <= 30),
  whatsapp          text check (length(whatsapp) <= 30),
  email             text check (length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address           text check (length(address) <= 200),
  comuna            text check (length(comuna) <= 60),
  city              text check (length(city) <= 60),
  occupation        text check (length(occupation) <= 80),
  prevision         text check (prevision in ('fonasa', 'isapre', 'particular', 'otra')),
  prevision_detail  text check (length(prevision_detail) <= 80),
  emergency_name    text check (length(emergency_name) <= 120),
  emergency_phone   text check (length(emergency_phone) <= 30),
  referral          text check (length(referral) <= 120),
  instagram         text check (length(instagram) <= 60),
  notes             text check (length(notes) <= 2000),
  consent_data      boolean not null default false,
  consent_photos    boolean not null default false,
  consent_marketing boolean not null default false,
  active            boolean not null default true,
  created_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index clients_search on public.clients (lower(first_names || ' ' || coalesce(last_name_p, '') || ' ' || coalesce(last_name_m, '')));
create index clients_phone on public.clients (phone);

create function public.clients_before_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.rut := public.rut_normalizar(nullif(btrim(new.rut), ''));
  new.updated_at := now();
  if tg_op = 'INSERT' then new.created_by := auth.uid(); new.created_at := now();
  else new.created_by := old.created_by; new.created_at := old.created_at; end if;
  return new;
end $$;
create trigger clients_before_write before insert or update on public.clients
  for each row execute function public.clients_before_write();

revoke all on public.clients from anon;
revoke delete, truncate on public.clients from authenticated;
alter table public.clients enable row level security;
create policy clients_read on public.clients for select to authenticated using (public.is_staff());
create policy clients_insert on public.clients for insert to authenticated with check (public.is_staff());
create policy clients_update on public.clients for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- Ficha clínica (1:1) -----------------------------------------------------
create table public.clinical_records (
  client_id           uuid primary key references public.clients (id) on delete restrict,
  medical_history     text check (length(medical_history) <= 4000),
  allergies           text check (length(allergies) <= 2000),
  medications         text check (length(medications) <= 2000),
  surgeries           text check (length(surgeries) <= 2000),
  smoker              boolean,
  alcohol             text check (length(alcohol) <= 200),
  pregnant            boolean,
  lactating           boolean,
  fitzpatrick         smallint check (fitzpatrick between 1 and 6),
  skin_type           text check (length(skin_type) <= 120),
  contraindications   text check (length(contraindications) <= 2000),
  previous_treatments text check (length(previous_treatments) <= 4000),
  other_notes         text check (length(other_notes) <= 4000),
  updated_by          uuid references auth.users (id) on delete set null,
  updated_at          timestamptz not null default now()
);

-- Evoluciones: append-only. appointment_id se enlaza a citas en T4.
create table public.clinical_notes (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.clients (id) on delete restrict,
  appointment_id   uuid,
  author_id        uuid references auth.users (id) on delete set null,
  body             text not null check (length(btrim(body)) between 1 and 5000),
  product          text check (length(product) <= 200),
  lot              text check (length(lot) <= 60),
  corrects_note_id uuid references public.clinical_notes (id) on delete restrict,
  created_at       timestamptz not null default clock_timestamp()
);
create index clinical_notes_client on public.clinical_notes (client_id, created_at desc);

create table public.clinical_access_log (
  id        bigint generated always as identity primary key,
  client_id uuid not null references public.clients (id) on delete restrict,
  user_id   uuid,
  action    text not null check (action in ('open', 'save', 'note', 'file')),
  at        timestamptz not null default clock_timestamp()
);
create index clinical_access_log_client on public.clinical_access_log (client_id, at desc);

revoke all on public.clinical_records, public.clinical_notes, public.clinical_access_log from anon, authenticated;
alter table public.clinical_records enable row level security;
alter table public.clinical_notes enable row level security;
alter table public.clinical_access_log enable row level security;

create function public.clinical_log(p_client uuid, p_action text) returns void
language sql security definer set search_path = ''
as $$ insert into public.clinical_access_log (client_id, user_id, action) values (p_client, auth.uid(), p_action) $$;
revoke execute on function public.clinical_log(uuid, text) from public, anon, authenticated;

create function public.clinical_guard(p_client uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'no autorizado' using errcode = '42501'; end if;
  if not exists (select 1 from public.clients where id = p_client) then
    raise exception 'cliente no existe' using errcode = 'P0002';
  end if;
end $$;
revoke execute on function public.clinical_guard(uuid) from public, anon, authenticated;

-- Abrir ficha: devuelve datos clínicos + evoluciones paginadas y deja registro.
create function public.open_clinical_record(p_client uuid, p_notes_limit int default 3, p_notes_offset int default 0)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare result jsonb;
begin
  perform public.clinical_guard(p_client);
  perform public.clinical_log(p_client, 'open');
  select jsonb_build_object(
    'record', (select to_jsonb(r) - 'client_id' from public.clinical_records r where r.client_id = p_client),
    'notes_total', (select count(*) from public.clinical_notes n where n.client_id = p_client),
    'notes', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select n.id, n.body, n.product, n.lot, n.appointment_id, n.corrects_note_id, n.created_at,
               coalesce(s.full_name, 'Usuario eliminado') as author_name
        from public.clinical_notes n left join public.staff s on s.user_id = n.author_id
        where n.client_id = p_client
        order by n.created_at desc
        limit least(greatest(p_notes_limit, 1), 100) offset greatest(p_notes_offset, 0)
      ) x), '[]'::jsonb)
  ) into result;
  return result;
end $$;

-- Guardar ficha: solo actualiza los campos presentes en p_data; ignora los desconocidos.
create function public.save_clinical_record(p_client uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.clinical_guard(p_client);
  insert into public.clinical_records (client_id) values (p_client) on conflict (client_id) do nothing;
  update public.clinical_records r set
    medical_history     = case when p_data ? 'medical_history'     then p_data ->> 'medical_history'     else r.medical_history end,
    allergies           = case when p_data ? 'allergies'           then p_data ->> 'allergies'           else r.allergies end,
    medications         = case when p_data ? 'medications'         then p_data ->> 'medications'         else r.medications end,
    surgeries           = case when p_data ? 'surgeries'           then p_data ->> 'surgeries'           else r.surgeries end,
    smoker              = case when p_data ? 'smoker'              then (p_data ->> 'smoker')::boolean    else r.smoker end,
    alcohol             = case when p_data ? 'alcohol'             then p_data ->> 'alcohol'             else r.alcohol end,
    pregnant            = case when p_data ? 'pregnant'            then (p_data ->> 'pregnant')::boolean  else r.pregnant end,
    lactating           = case when p_data ? 'lactating'           then (p_data ->> 'lactating')::boolean else r.lactating end,
    fitzpatrick         = case when p_data ? 'fitzpatrick'         then (p_data ->> 'fitzpatrick')::smallint else r.fitzpatrick end,
    skin_type           = case when p_data ? 'skin_type'           then p_data ->> 'skin_type'           else r.skin_type end,
    contraindications   = case when p_data ? 'contraindications'   then p_data ->> 'contraindications'   else r.contraindications end,
    previous_treatments = case when p_data ? 'previous_treatments' then p_data ->> 'previous_treatments' else r.previous_treatments end,
    other_notes         = case when p_data ? 'other_notes'         then p_data ->> 'other_notes'         else r.other_notes end,
    updated_by = auth.uid(),
    updated_at = now()
  where r.client_id = p_client;
  perform public.clinical_log(p_client, 'save');
end $$;

-- Nueva evolución (las correcciones son evoluciones nuevas que apuntan a la anterior).
create function public.add_clinical_note(
  p_client uuid, p_body text, p_appointment uuid default null, p_product text default null,
  p_lot text default null, p_corrects uuid default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare new_id uuid;
begin
  perform public.clinical_guard(p_client);
  if p_corrects is not null and not exists (
    select 1 from public.clinical_notes where id = p_corrects and client_id = p_client
  ) then
    raise exception 'La evolución corregida es de otro cliente' using errcode = '22023';
  end if;
  insert into public.clinical_notes (client_id, appointment_id, author_id, body, product, lot, corrects_note_id)
  values (p_client, p_appointment, auth.uid(), p_body, nullif(btrim(p_product), ''), nullif(btrim(p_lot), ''), p_corrects)
  returning id into new_id;
  perform public.clinical_log(p_client, 'note');
  return new_id;
end $$;

-- Registro de accesos: solo CEO.
create function public.clinical_access_log_for(p_client uuid)
returns table (user_id uuid, full_name text, action text, at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_ceo() then raise exception 'no autorizado' using errcode = '42501'; end if;
  return query
    select l.user_id, s.full_name, l.action, l.at
    from public.clinical_access_log l left join public.staff s on s.user_id = l.user_id
    where l.client_id = p_client order by l.at desc limit 200;
end $$;

revoke execute on function public.open_clinical_record(uuid, int, int), public.save_clinical_record(uuid, jsonb),
  public.add_clinical_note(uuid, text, uuid, text, text, uuid), public.clinical_access_log_for(uuid) from public, anon;
grant execute on function public.open_clinical_record(uuid, int, int), public.save_clinical_record(uuid, jsonb),
  public.add_clinical_note(uuid, text, uuid, text, text, uuid), public.clinical_access_log_for(uuid) to authenticated;

-- Archivos (fotos antes/después, consentimientos firmados) --------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fichas', 'fichas', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

create policy fichas_read on storage.objects for select to authenticated
  using (bucket_id = 'fichas' and public.is_staff());
create policy fichas_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'fichas' and public.is_staff());
-- Sin políticas de update/delete: los archivos de la ficha no se reemplazan ni se borran.

create table public.client_files (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id) on delete restrict,
  path        text not null unique check (length(path) <= 300 and split_part(path, '/', 1) = client_id::text),
  kind        text not null check (kind in ('foto', 'consentimiento', 'examen', 'otro')),
  label       text check (length(label) <= 120),
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create function public.client_files_before_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.uploaded_by := auth.uid();
  new.created_at := now();
  perform public.clinical_log(new.client_id, 'file');
  return new;
end $$;
create trigger client_files_before_insert before insert on public.client_files
  for each row execute function public.client_files_before_insert();

revoke all on public.client_files from anon;
revoke update, delete, truncate on public.client_files from authenticated;
alter table public.client_files enable row level security;
create policy client_files_read on public.client_files for select to authenticated using (public.is_staff());
create policy client_files_insert on public.client_files for insert to authenticated with check (public.is_staff());
