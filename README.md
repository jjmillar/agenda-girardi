# Agenda Girardi

Agenda y CRM personal de Girardi Clínica (uso interno, no es un producto a la venta). SPA minimalista pensada para el celular: agenda del día en lista, clientes con ficha clínica, servicios con insumos, inventario por sede e inbox unificado de WhatsApp, Instagram y Messenger.

En producción: **https://agenda.esteticagirardi.com** (instalable como app desde Ajustes).

## Stack
Vite + React + TypeScript. Tests con Vitest + Testing Library.

## Comandos
- `npm run dev`: servidor local
- `npm test`: tests
- `npm run build`: build de producción
- `npm run lint`: lint

## Metodología
ODD: cada funcionalidad se documenta en `odd/tasks/<feature>.md` y se implementa una tarea por commit, con el test escrito primero.

> Repo público: nunca subir datos reales de clientes ni secretos.

## Supabase y Netlify
- **Supabase:** proyecto `sfjrukybjpzzocyalgeg` (sa-east-1). Migraciones en `supabase/migrations`, con RLS en toda tabla. Reglas de seguridad en `docs/security.md`.
- **Variables:** copiar `.env.example` a `.env.local`. En Netlify ya están cargadas.
- **Deploy:** cada push a `main` publica en https://agenda.esteticagirardi.com (también `agenda-girardi.netlify.app`). Cabeceras de seguridad y CSP en `netlify.toml`.
- **Auth:** sin registro público. Solo entra quien el CEO invita, con contraseña de 10 caracteres o más (mayúsculas, minúsculas y números). La verificación en 2 pasos (TOTP) es obligatoria solo para el CEO, que administra usuarios y Meta.

## Permisos
| | CEO | Admin | Nicole |
|---|---|---|---|
| Agenda, clientes y ficha clínica, inbox | sí | sí | sí |
| Servicios, precios, inventario, sedes, profesionales | editar | editar | solo ver |
| Usuarios y conexión con Meta | sí | no | no |

La seguridad real la imponen RLS y las RPC de la base; la app solo decide qué mostrar.

## Primer CEO (una vez)
1. Poner en `~/.secrets/agenda-girardi.env`: `CEO_EMAIL`, `CEO_NAME` y `APP_URL=https://agenda.esteticagirardi.com`.
2. `node scripts/bootstrap-ceo.mjs`: invita al correo y crea la fila `staff` con rol CEO (no imprime el correo).
3. El enlace del correo lleva a `/bienvenida`: crear contraseña; como CEO, después se activa la verificación en 2 pasos.

Los demás usuarios se invitan desde **Ajustes → Usuarios** (Edge Function `invite-staff`).

## Meta (WhatsApp, Instagram, Messenger)
- Webhook: `https://sfjrukybjpzzocyalgeg.supabase.co/functions/v1/meta-webhook` (desplegada con `--no-verify-jwt`; valida la firma `X-Hub-Signature-256`).
- Secretos de Edge Functions (`npx supabase secrets set …`): `META_APP_SECRET`, `META_VERIFY_TOKEN`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `META_PAGE_TOKEN`. Opcionales: `APP_URL`, `APP_ORIGINS`.
- Los tokens nunca se guardan en tablas ni pasan por el navegador. Pasos detallados en **Ajustes → Conexión con Meta**.

## App instalable (PWA)
`public/manifest.webmanifest`, íconos en `public/icons` y `public/sw.js`. El service worker solo cachea el shell estático del mismo origen (navegaciones y `/assets`): nunca respuestas de Supabase.
