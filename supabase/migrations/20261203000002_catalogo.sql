-- T2 · Catálogo: sedes, profesionales, servicios, inventario y stock por sede.
-- Lectura: todo el staff (is_staff). Escritura: ceo/admin (can_manage). anon: nada.

create table public.sedes (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(btrim(name)) between 1 and 80),
  address    text check (length(address) <= 200),
  phone      text check (length(phone) <= 30),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.sedes (name) values
  ('Antofagasta'), ('Calama'), ('Arica'), ('Iquique'), ('La Serena'), ('Santiago');

create table public.professionals (
  id         uuid primary key default gen_random_uuid(),
  full_name  text not null check (length(btrim(full_name)) between 1 and 120),
  specialty  text check (length(specialty) <= 80),
  phone      text check (length(phone) <= 30),
  email      text check (length(email) <= 254),
  user_id    uuid references auth.users (id) on delete set null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.professional_sedes (
  professional_id uuid not null references public.professionals (id) on delete cascade,
  sede_id         uuid not null references public.sedes (id) on delete cascade,
  primary key (professional_id, sede_id)
);

create table public.services (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) between 1 and 120),
  category     text check (length(category) <= 60),
  duration_min integer not null check (duration_min between 5 and 600),
  price        integer not null check (price >= 0),          -- CLP, sin decimales
  description  text check (length(description) <= 1000),
  color        text check (color ~ '^#[0-9a-fA-F]{6}$'),
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

create table public.inventory_items (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 120),
  sku        text unique check (length(sku) <= 50),
  unit       text not null default 'unidad' check (length(btrim(unit)) between 1 and 20),
  cost       integer not null default 0 check (cost >= 0),    -- CLP por unidad
  min_stock  numeric(12, 2) not null default 0 check (min_stock >= 0),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Insumos que consume cada sesión de un servicio.
create table public.service_items (
  service_id uuid not null references public.services (id) on delete cascade,
  item_id    uuid not null references public.inventory_items (id) on delete restrict,
  quantity   numeric(12, 2) not null check (quantity > 0),
  primary key (service_id, item_id)
);

-- El stock nace de movimientos inmutables. appointment_id se enlaza en T4 (citas).
create table public.inventory_movements (
  id             uuid primary key default gen_random_uuid(),
  item_id        uuid not null references public.inventory_items (id) on delete restrict,
  sede_id        uuid not null references public.sedes (id) on delete restrict,
  delta          numeric(12, 2) not null check (delta <> 0),
  reason         text not null check (reason in ('compra', 'ajuste', 'consumo', 'traspaso')),
  note           text check (length(note) <= 300),
  appointment_id uuid,
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index inventory_movements_item_sede on public.inventory_movements (item_id, sede_id);

-- El autor siempre es quien inserta (no se puede falsificar).
create function public.inventory_movements_author() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin new.created_by := auth.uid(); return new; end $$;
create trigger inventory_movements_author before insert on public.inventory_movements
  for each row execute function public.inventory_movements_author();

-- Stock por producto y sede (también los que aún no tienen movimientos).
create view public.inventory_stock with (security_invoker = true) as
select i.id as item_id, s.id as sede_id,
       coalesce(sum(m.delta), 0) as quantity,
       coalesce(sum(m.delta), 0) < i.min_stock as low
from public.inventory_items i
cross join public.sedes s
left join public.inventory_movements m on m.item_id = i.id and m.sede_id = s.id
where i.active and s.active
group by i.id, s.id, i.min_stock;

-- Privilegios: anon nada; authenticated lee y escribe lo que RLS permita; movimientos sin update/delete.
revoke all on public.sedes, public.professionals, public.professional_sedes, public.services,
  public.inventory_items, public.service_items, public.inventory_movements, public.inventory_stock from anon;
revoke update, delete, truncate on public.inventory_movements from authenticated;

alter table public.sedes enable row level security;
alter table public.professionals enable row level security;
alter table public.professional_sedes enable row level security;
alter table public.services enable row level security;
alter table public.inventory_items enable row level security;
alter table public.service_items enable row level security;
alter table public.inventory_movements enable row level security;

create policy sedes_read on public.sedes for select to authenticated using (public.is_staff());
create policy sedes_write on public.sedes for all to authenticated using (public.can_manage()) with check (public.can_manage());
create policy professionals_read on public.professionals for select to authenticated using (public.is_staff());
create policy professionals_write on public.professionals for all to authenticated using (public.can_manage()) with check (public.can_manage());
create policy professional_sedes_read on public.professional_sedes for select to authenticated using (public.is_staff());
create policy professional_sedes_write on public.professional_sedes for all to authenticated using (public.can_manage()) with check (public.can_manage());
create policy services_read on public.services for select to authenticated using (public.is_staff());
create policy services_write on public.services for all to authenticated using (public.can_manage()) with check (public.can_manage());
create policy inventory_items_read on public.inventory_items for select to authenticated using (public.is_staff());
create policy inventory_items_write on public.inventory_items for all to authenticated using (public.can_manage()) with check (public.can_manage());
create policy service_items_read on public.service_items for select to authenticated using (public.is_staff());
create policy service_items_write on public.service_items for all to authenticated using (public.can_manage()) with check (public.can_manage());
create policy inventory_movements_read on public.inventory_movements for select to authenticated using (public.is_staff());
create policy inventory_movements_insert on public.inventory_movements for insert to authenticated with check (public.can_manage());
