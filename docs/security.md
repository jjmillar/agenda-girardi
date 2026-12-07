# Seguridad · Agenda Girardi

Software personal de Girardi Clínica. Maneja fichas clínicas (datos de salud sensibles, Ley 20.584 y Ley 21.719), así que la seguridad es el primer criterio de cada cambio (OWASP Top 10 2025, ASVS 5).

## Reglas
1. **Sin registro público.** Solo entran usuarios que el CEO invita (Edge Function `invite-staff`). Signups deshabilitados en Supabase Auth.
2. **MFA solo para el CEO (decisión del usuario, 2026-12-04).** Toda política RLS pasa por `is_staff()`, `can_manage()` o `is_ceo()`, que llaman a `mfa_ok()`: admin y owner pasan con contraseña (aal1); el CEO necesita `aal2`, y sin él no tiene ningún permiso. Un helper nuevo debe seguir pasando por `mfa_ok()`.
3. **Roles** (`app_role`):
   - `ceo`: todo, más usuarios/permisos y la conexión con Meta (`is_ceo()`).
   - `admin`: todo menos usuarios/permisos y Meta (`can_manage()`).
   - `owner` (antes `nicole`; es Nicole Vollaire): agenda, clientes con ficha clínica, inbox y contabilidad; lee servicios e inventario sin editarlos (`is_staff()`).
4. **RLS en todas las tablas.** Sin política de escritura = no se escribe. `staff` solo cambia por RPC del CEO o service role.
5. **Funciones:** nacen sin `execute` para PUBLIC/anon/authenticated (default privileges en la migración base). Cada RPC lleva `grant execute … to authenticated` explícito. Las `security definer` llevan `set search_path = ''` y nombres calificados.
6. **Ficha clínica:** las evoluciones son append-only (no se editan ni se borran) y cada apertura queda en `clinical_access_log`. Los archivos van en un bucket privado con URLs firmadas de vida corta.
7. **Secretos:** nunca en el repo (es público) ni en el frontend. El frontend usa solo la clave publicable. Los tokens de Meta viven en secretos de Edge Functions. El correo del CEO se asigna con `scripts/bootstrap-ceo.mjs` leyendo `~/.secrets/agenda-girardi.env`.
8. **Datos reales:** nunca en tests, seeds ni capturas. Los tests usan `qa-*@example.com`.
9. **Cabeceras:** CSP por visita con nonce (`proxy.ts` + `src/lib/csp.ts`: `script-src 'self' 'nonce-…' 'strict-dynamic'`, sin `unsafe-inline`; `unsafe-eval` solo en `next dev`), y HSTS, nosniff, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy y COOP desde `next.config.ts`. Todo script inline propio lleva el nonce (`headers().get('x-nonce')`); nada de estilos inline en elementos `<style>` (por eso `app/(app)/error.tsx` reemplaza la pantalla de error de Next). El service worker cachea solo el shell estático, nunca respuestas de Supabase.

## Cómo se prueba
- `npm test` corre los tests de base de datos en PGlite (`supabase/tests/db.ts` imita roles, auth y storage de Supabase; eso vive solo en el arnés, nunca en migraciones).
- Cada migración trae su test: anon y otros roles deben quedar denegados, y aal1 también.
- Después de `supabase db push`: `npx supabase db advisors --linked --type security`.
