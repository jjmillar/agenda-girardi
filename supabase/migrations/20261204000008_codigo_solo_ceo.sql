-- T18 · Verificación en 2 pasos obligatoria solo para el CEO (decisión del usuario, 2026-12-04).
-- Admin y nicole entran con contraseña (aal1). El CEO sin código (aal1) no tiene ningún permiso:
-- is_staff, can_manage e is_ceo siguen pasando por mfa_ok(), así que usuarios, roles y Meta exigen aal2.
create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal' = 'aal2', false)
      or coalesce(public.my_role() <> 'ceo', false)
$$;
