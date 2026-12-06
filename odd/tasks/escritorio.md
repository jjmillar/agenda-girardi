# Versión escritorio sin espacio desperdiciado

## Objective
El usuario aprueba todo el diseño móvil, pero en escritorio "se desperdicia demasiado espacio". Auditoría impeccable a 1440 px: cada página vive en una columna de 46rem (736 px) centrada, ~49 % del ancho vacío; listas de elementos equivalentes en una sola columna; filtros estirados a todo el ancho; acciones de la cabecera bajo el título; Contabilidad apila resumen, categorías, movimientos y devoluciones en una columna larga. Se mejora SOLO desde 1024 px: bajo 1024 px (celular y tablet) nada cambia.

## Specs
- **S1 Página ancha.** "vas a hacer un auditoria para desktop y lo mejoraras, ya que se desperdicia demasiado espacio en la version desktop". Desde 1024 px la página usa hasta 80rem de ancho con margen lateral de 40 px; la cabecera pone las acciones a la derecha, en la línea del subtítulo (bajo la marca), en vez de debajo del título. Bajo 1024 px la página sigue en 46rem.
- **S2 Listas en grilla.** "me gusta el diseño de todo lo mobile". Desde 1024 px, las listas de elementos equivalentes (clientes .clients, inventario .stock, servicios .svcs, inbox .convs, devoluciones .refunds) se reparten en columnas automáticas de al menos 22rem (grid auto-fill), con la misma tarjeta del móvil, alineadas arriba. Ajustes (.accs) pasa a dos columnas alineadas arriba.
- **S3 Filtros a su medida.** Desde 1024 px, el buscador de Clientes (.search) y los selectores de filtro que van solos en la página (sede de Inventario, estado de Devoluciones) miden como máximo 24rem en vez de estirarse a todo el ancho.
- **S4 Cita en un renglón.** "me gusta el diseño de todo lo mobile": la agenda sigue siendo una lista por hora (un libro de citas, no una grilla de tarjetas). Desde 1024 px cada cita ocupa un renglón: hora | cliente | servicio (con su punto de color) | profesional · sede | estado, en columnas alineadas entre renglones. Bajo 1024 px se mantiene la tarjeta de dos líneas.
- **S5 Contabilidad en dos columnas.** Desde 1024 px: a la izquierda el resumen del mes y Por categoría (columna fija ~24rem, pegada arriba al hacer scroll); a la derecha Movimientos y Devoluciones. En móvil el orden sigue siendo resumen, categorías, movimientos, devoluciones.

## Tasks
- [x] T1 [S1, S2, S3] Página ancha, listas en grilla, filtros y Ajustes desde 1024 px
  - Files: src/shell/page.css, src/index.css, src/modules/clientes/clientes.css, src/modules/inventario/inventario.css, src/modules/servicios/servicios.css, src/modules/inbox/inbox.css, src/modules/devoluciones/devoluciones.css, src/modules/ajustes/ajustes.css, tests/escritorio.test.ts
  - Test: tests/escritorio.test.ts
  - Run: npx vitest run tests/escritorio.test.ts
  - Risk: item 6 (el aspecto visual solo se verifica con capturas; Claude revisa 390/1024/1440 claro/oscuro)
  - UI: impeccable layout
- [x] T2 [S4, S5] Cita en un renglón y Contabilidad en dos columnas desde 1024 px
  - Files: src/modules/agenda/agenda.css, src/modules/contabilidad/Contabilidad.tsx, src/modules/contabilidad/contabilidad.css, tests/escritorioPaginas.test.ts
  - Test: tests/escritorioPaginas.test.ts
  - Run: npx vitest run tests/escritorioPaginas.test.ts
  - Risk: item 6 (el aspecto visual solo se verifica con capturas; Claude revisa 390/1024/1440 claro/oscuro)
  - UI: impeccable layout

## Verification
- npm test (app; la BD aparte con --maxWorkers=3), npx tsc -b, npm run lint, npm run build
- Capturas con el arnés a 390, 1024 y 1440, claro y oscuro: móvil idéntico al actual

## Log
- 2026-12-05 L1 Usuario: "me gusta el diseño de todo lo mobile. Pero vas a hacer un auditoria para desktop y lo mejoraras, ya que se desperdicia demasiado espacio en la version desktop. Siempre usa el mcp de desarrollo y usa la skill "impecable" en la auditoria y puesta en marcha del codigo"
- 2026-12-05 L2 Auditoría impeccable 1440 px: Responsivo escritorio 1/4 (columna de 46rem, 49 % vacío; listas en una columna), Integridad 2/4 (filtros a todo el ancho, acciones bajo el título, Contabilidad en una columna larga); A11y/Rendimiento/Temas sin cambios desde PI-T1.
- 2026-12-05 T1 partial: RED `npx vitest run tests/escritorio.test.ts` falló antes de implementar (observado); alcance ok; Riesgo: item 6 (el aspecto visual solo se verifica con capturas; Claude revisa 390/1024/1440 claro/oscuro); BLOQUEOS: GREEN no observado: `npx vitest run tests/escritorio.test.ts` sigue fallando tras una corrección (status: partial) | Verificación con fallos
- 2026-12-05 T1 partial: RED `npx vitest run tests/escritorio.test.ts` falló antes de implementar (observado); alcance ok; Riesgo: item 6 (el aspecto visual solo se verifica con capturas; Claude revisa 390/1024/1440 claro/oscuro); BLOQUEOS: En RED el worker tocó archivos que no son el test: src/modules/clientes/clientes.css, src/modules/inbox/inbox.css, src/modules/inventario/inventario.css, src/modules/servicios/servicios.css, src/shell/page.css | GREEN no observado: `npx vitest run tests/escritorio.test.ts` sigue fallando tras una corrección (status: partial) | Verificación con fallos
- 2026-12-05 T1 partial: RED `npx vitest run tests/escritorio.test.ts` falló antes de implementar (observado); alcance ok; Riesgo: item 6 (el aspecto visual solo se verifica con capturas; Claude revisa 390/1024/1440 claro/oscuro); BLOQUEOS: En RED el worker tocó archivos que no son el test: src/modules/clientes/clientes.css, src/shell/page.css | GREEN no observado: `npx vitest run tests/escritorio.test.ts` sigue fallando tras una corrección (status: partial) | Verificación con fallos
- 2026-12-05 T1 partial: RED `npx vitest run tests/escritorio.test.ts` falló antes de implementar (observado); alcance ok; Riesgo: item 6 (el aspecto visual solo se verifica con capturas; Claude revisa 390/1024/1440 claro/oscuro); BLOQUEOS: GREEN no observado: `npx vitest run tests/escritorio.test.ts` sigue fallando tras una corrección (status: partial) | El worker no cambió nada | Verificación con fallos
- 2026-12-06 L3 T1: el worker del MCP escribió el test y se observó RED (3 fallos), pero el GREEN no pudo completarse por cupo de Gemini (Flash Lite: tokens por minuto; Flash: 20 pedidos/día). El usuario eligió «Escribirlo yo». RED reobservado en el repo (3/3 fallan); GREEN: bloques @media (min-width: 1024px) en page.css (80rem, 40 px, acciones a la derecha con padding-inline-end 11.5rem para no pisar la marca), grillas auto-fill ≥22rem en .clients/.stock/.svcs/.convs/.refunds, .accs en 2 columnas, .search/#inv-sede/#rf-filter ≤24rem. tests/escritorio.test.ts 3/3. Impeccable: capturas 1440/1024 claro/oscuro y 390 oscuro; defecto botón-sobre-marca corregido; móvil idéntico.
- 2026-12-06 L4 T2 (escrito por Claude, misma decisión del usuario): RED 2/2 (sin renglón de escritorio en la cita; Contabilidad sin columnas). GREEN: .appt en un renglón desde 1024 px (hora | cliente | servicio con punto | profesional · sede | estado; .appt__meta display: contents), columnas rebalanceadas tras ver 1024 px (cliente 1.1fr); Contabilidad con books-grid (24rem fijo y pegado arriba con resumen y categorías | movimientos y devoluciones), mismo orden en móvil. tests/escritorioPaginas.test.ts 2/2; suite 157/157; tsc y lint ok. Impeccable: capturas 1440/1024/390, claro/oscuro.
