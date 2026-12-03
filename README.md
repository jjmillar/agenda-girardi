# Agenda Girardi

Sistema de agendamiento online y CRM (servicios, stock, clientes). SPA minimalista, pensada primero para celular.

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
- Supabase: proyecto `sfjrukybjpzzocyalgeg` (sa-east-1). Migraciones en `supabase/migrations`, con RLS en toda tabla.
- Variables: copiar `.env.example` a `.env.local`. En Netlify ya están cargadas.
- Deploy: cada push a `main` publica en https://agenda-girardi.netlify.app.
