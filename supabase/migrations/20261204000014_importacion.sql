-- I3: la clínica atiende citas que se cruzan (Agendapia las tiene). La base ya no las bloquea;
-- "Nueva cita" avisa del cruce y pide confirmar.
alter table public.appointments drop constraint appointments_no_overlap;
create index appointments_professional_time on public.appointments (professional_id, starts_at);

-- I4: vínculo entre lo importado y su ID en el sistema de origen, para re-sincronizar sin duplicar.
-- Solo el service_role (scripts de importación); el equipo no lo lee ni lo escribe.
create table public.import_links (
  source      text not null check (source in ('agendapia')),
  entity      text not null check (entity in ('client', 'appointment', 'service')),
  external_id text not null check (length(external_id) between 1 and 100),
  local_id    uuid not null,
  imported_at timestamptz not null default now(),
  primary key (source, entity, external_id)
);
create index import_links_local on public.import_links (local_id);
revoke all on public.import_links from public, anon, authenticated;
grant select, insert, update, delete on public.import_links to service_role;
alter table public.import_links enable row level security;
