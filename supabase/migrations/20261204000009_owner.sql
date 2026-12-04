-- C1 · El rol "nicole" pasa a llamarse "owner" (decisión del usuario, 2026-12-04). Mismos permisos;
-- las filas existentes conservan su valor, solo cambia el nombre del valor del enum.
alter type public.app_role rename value 'nicole' to 'owner';
