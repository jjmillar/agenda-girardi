-- T16 · Una sola política de lectura por tabla: las de escritura "for all" también evaluaban SELECT.
-- Mismos permisos: staff lee; CEO/admin (can_manage) crean, editan y borran.

drop policy sedes_write on public.sedes;
create policy sedes_insert on public.sedes for insert to authenticated with check (public.can_manage());
create policy sedes_update on public.sedes for update to authenticated using (public.can_manage()) with check (public.can_manage());
create policy sedes_delete on public.sedes for delete to authenticated using (public.can_manage());

drop policy professionals_write on public.professionals;
create policy professionals_insert on public.professionals for insert to authenticated with check (public.can_manage());
create policy professionals_update on public.professionals for update to authenticated using (public.can_manage()) with check (public.can_manage());
create policy professionals_delete on public.professionals for delete to authenticated using (public.can_manage());

drop policy professional_sedes_write on public.professional_sedes;
create policy professional_sedes_insert on public.professional_sedes for insert to authenticated with check (public.can_manage());
create policy professional_sedes_update on public.professional_sedes for update to authenticated using (public.can_manage()) with check (public.can_manage());
create policy professional_sedes_delete on public.professional_sedes for delete to authenticated using (public.can_manage());

drop policy services_write on public.services;
create policy services_insert on public.services for insert to authenticated with check (public.can_manage());
create policy services_update on public.services for update to authenticated using (public.can_manage()) with check (public.can_manage());
create policy services_delete on public.services for delete to authenticated using (public.can_manage());

drop policy inventory_items_write on public.inventory_items;
create policy inventory_items_insert on public.inventory_items for insert to authenticated with check (public.can_manage());
create policy inventory_items_update on public.inventory_items for update to authenticated using (public.can_manage()) with check (public.can_manage());
create policy inventory_items_delete on public.inventory_items for delete to authenticated using (public.can_manage());

drop policy service_items_write on public.service_items;
create policy service_items_insert on public.service_items for insert to authenticated with check (public.can_manage());
create policy service_items_update on public.service_items for update to authenticated using (public.can_manage()) with check (public.can_manage());
create policy service_items_delete on public.service_items for delete to authenticated using (public.can_manage());
