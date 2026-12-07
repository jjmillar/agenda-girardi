# Migración de Agenda Girardi a Next.js

## Objective
"Vamos a hacer el refactor a next.js". Hoy la app es Vite + React Router (SPA estática en Netlify). El usuario quiere Next.js por escalabilidad, manteniendo que corra como SPA, con layouts para los menús. Decisión del usuario (2026-12-07): Next.js con servidor en Netlify (no exportación estática), CSP estricta con nonce por visita. Sin cambios visibles ni de datos: misma UI, mismas rutas, mismo Supabase (RLS manda).

## Specs
- **S1 Mismas rutas.** App Router de Next.js con las mismas URLs: /, /clientes, /servicios, /inventario, /devoluciones, /contabilidad, /inbox, /ajustes y /bienvenida; una ruta desconocida vuelve a /. Los enlaces con parámetros siguen funcionando (/clientes?c=<id>, /ajustes#meta).
- **S2 SPA con layouts.** Cambiar de menú no recarga la página: navegación de cliente (next/link, next/navigation). La puerta de sesión (login, verificación, sin acceso) y el menú flotante con el botón «+» viven en un layout compartido; cada menú es una página dentro de ese layout. La agenda carga primero y el resto se descarga al abrirse.
- **S3 Seguridad igual o mejor.** CSP por visita con nonce: script-src 'self' 'nonce-…' 'strict-dynamic' (sin 'unsafe-inline' ni 'unsafe-eval' en producción); el resto de la política igual que hoy (solo el propio origen y el proyecto Supabase por HTTPS/WSS, frame-ancestors 'none', object-src 'none'). Se mantienen HSTS, nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy y COOP. Cero violaciones de CSP en el navegador. Ninguna clave secreta en el cliente: solo la publicable.
- **S4 Variables de entorno.** NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY reemplazan a las VITE_*, en .env.local y en Netlify.
- **S5 Tema sin parpadeo.** El tema guardado (claro por defecto, oscuro o «como el teléfono») se aplica antes del primer pintado, igual que hoy.
- **S6 PWA intacta.** Manifest, íconos, instalación y service worker siguen funcionando; el service worker cachea solo el shell estático del mismo origen (/_next/static e íconos) y nunca respuestas de Supabase.
- **S7 Calidad.** Todos los tests existentes pasan (adaptados a next/navigation), más lint, tsc y build de Next. © 2026.

## Tasks
- [x] T1 [S1, S2, S4, S5, S7] Next.js App Router: layout raíz (metadatos de index.html, tema antes de pintar), layout de la app (sesión + menú flotante), una página por menú; reemplazar React Router por next/link y next/navigation; variables NEXT_PUBLIC_*; quitar Vite del build (Vitest sigue para tests)
  - Files: package.json, package-lock.json, next.config.ts, next-env.d.ts, tsconfig*.json, vite.config.ts, vitest.config.ts, index.html, .gitignore, .env.example, app/**, src/**, src/App.test.tsx
  - Test: src/App.test.tsx
  - Risk: item 5 (cambio de framework y dependencias; build y despliegue)
  - UI: impeccable audit
- [x] T2 [S3] CSP con nonce por visita y cabeceras de seguridad desde Next.js (proxy), con test de la política
  - Files: proxy.ts, src/lib/csp.ts, src/lib/csp.test.ts, next.config.ts, app/layout.tsx, app/(app)/error.tsx, docs/security.md
  - Test: src/lib/csp.test.ts
  - Risk: item 2 (cabeceras de seguridad)
  - UI: impeccable harden
- [x] T3 [S6] Service worker y Netlify para Next.js: cachear /_next/static, netlify.toml sin el redirect de SPA ni la CSP estática
  - Files: public/sw.js, netlify.toml, src/pwa/**, app/**
  - No TDD: el service worker y la configuración de Netlify solo se prueban en el navegador y en el despliegue
  - Risk: item 5 (despliegue)
  - UI: impeccable harden
- [x] T4 [S3, S4, S6] Despliegue: variables NEXT_PUBLIC_* en Netlify, deploy de prueba (draft) verificado en el navegador antes de publicar en main
  - Files: netlify.toml
  - No TDD: verificación en el sitio desplegado (cabeceras, CSP sin violaciones, login, navegación, SW)
  - Risk: item 5 (producción)

## Verification
- npm test, npx tsc --noEmit, npm run lint, npm run build
- Capturas 390/1440 claro/oscuro de cada menú (sin cambios visuales) y consola sin violaciones de CSP
- Deploy draft en Netlify: cabeceras, login, navegación entre menús sin recarga, service worker

## Log
- 2026-12-07 L1 Usuario: "si me refiero a esta. En el mcp de desarrollo siempre explicito que usemos next.js por temas de escalaiblidad. Ademas me gusta como corre como spa. Los layouts son geniales para los menus y otras cosas. Vamos a hacer el refactor a next.js y agrega al mcp de desarrollo de software que siempre usemos next.js por defecto, a menos que se diga lo contrario"
- 2026-12-07 L2 Usuario eligió «Con servidor (Recomendado)»: Next.js completo en Netlify con CSP estricta con nonce.
- 2026-12-07 T1 completed: RED observado (src/App.test.tsx: 3 tests nuevos fallaban: sin páginas del App Router, el layout ignoraba la página, React Router en uso). GREEN: Next.js 16.5.1 App Router; app/layout.tsx (metadatos de index.html + tema antes de pintar con THEME_BOOT), app/(app)/layout.tsx (puerta de sesión + Shell con menú flotante y pop-ups de «+»), una página por menú, /bienvenida y [...resto] → redirect('/'); next/link + usePathname (aria-current) en el menú, useRouter/useSearchParams en Clientes, Navigate propio; NEXT_PUBLIC_*; Vite queda solo para Vitest. Tests: app 95/95, DB 107/107, tsc, lint, next build ok, npm audit 0. impeccable audit: capturas 390 claro (agenda, detalle, clientes, ficha, contabilidad, devoluciones, servicios, inventario, inbox, ajustes, menú, crear, login, bienvenida) y 1440 oscuro: sin cambios visuales ni errores de consola; navegación entre menús sin recarga y atrás cierra la ficha (verificado con Playwright sobre next start). Pendiente T2: hoy el script del tema es inline y aún no hay CSP en Next.
- 2026-12-07 T2 completed: RED observado (src/lib/csp.test.ts: no existía ./csp). GREEN 5/5: buildCsp con nonce + strict-dynamic (unsafe-eval solo en dev), SECURITY_HEADERS en next.config, proxy.ts con nonce de 18 bytes aleatorios por visita (no en estáticos ni prefetch), nonce en el script del tema. Navegador (next start): cabeceras presentes; 0 violaciones de CSP en agenda, login, bienvenida, ficha, giftcards, menú, crear y navegación SPA (claro/oscuro). Hallazgo: la pantalla de error de Next usa <style> inline (bloqueado por la CSP) → app/(app)/error.tsx propio con Page/.empty/.btn, verificado forzando un fallo: se ve con el diseño de la app y sin violaciones. Todas las rutas pasan a dinámicas (ƒ) por el nonce, como se esperaba con servidor.
- 2026-12-07 T3 completed (No TDD): sw.js v3 cachea /_next/static e íconos (antes /assets); netlify.toml sin redirect de SPA, publish .next y SIN la CSP estática (dos CSP se aplican juntas y la vieja bloquearía los scripts con nonce); quedan no-cache de sw.js y el tipo del manifest. Navegador (next start): SW activo y controlando, caché ag-shell-v3 con 21 archivos de /_next/static + shell, 0 respuestas de Supabase; manifest application/manifest+json.
- 2026-12-07 T4 partial: NEXT_PUBLIC_SUPABASE_URL/PUBLISHABLE_KEY agregadas en Netlify (VITE_* siguen). Deploy draft con `netlify deploy --build` falló localmente: el log solo dice 'Error while running build' más el aviso de que Next ignoró ~/package-lock.json (fijar turbopack.root en next.config). Pendiente: arreglar eso, deploy draft, verificar cabeceras/CSP/login/SW en la URL draft, pedir OK y merge a main.
- 2026-12-07 L3 T4: el adaptador de Netlify falla en Windows al empaquetar el proxy (no encuentra el runtime de Node, igual con webpack); el usuario eligió «Deploy de rama»: allowed_branches main+nextjs, push de nextjs. Primer deploy: 404 en todo (Netlify detectaba Next pero no corría el adaptador; el sitio nació como SPA de Vite) → [[plugins]] @netlify/plugin-nextjs explícito. Verificado en https://nextjs--agenda-girardi.netlify.app: cabeceras de seguridad + CSP con nonce distinto por visita; 0 violaciones de CSP ni errores en agenda, login, bienvenida, ficha, giftcards, menú, crear y navegación; /no-existe termina en /; SW v3 activo, 21 archivos de /_next/static, 0 de Supabase. Navegación: 280-900 ms por menú (ida al servidor) → staleTimes.dynamic 300 + prefetch de las secciones al entrar: 60-70 ms tras la carga. Pendiente: OK del usuario para merge a main; después quitar VITE_* de Netlify y volver allowed_branches a [main].
- 2026-12-07 T4 completed: usuario «Sí, publicar». main = 92c8e75, deploy de producción ready. agenda.esteticagirardi.com: CSP con nonce por visita, HSTS 2 años, X-Frame DENY; navegador claro/oscuro: login, agenda, ficha, navegación (57-180 ms tras la primera) y SW v3 sin errores ni violaciones de CSP. Limpieza: VITE_* borradas de Netlify, allowed_branches vuelve a [main], publish .next. Cierre: S1-S7 verificados con evidencia (tests 100 app + 107 DB, tsc, lint, build, capturas, deploy).
