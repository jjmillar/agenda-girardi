# Devoluciones dentro de Contabilidad

## Objective
Las devoluciones se gestionan dentro de Contabilidad, junto al dinero que restan, en una sola página. Se respetan los permisos de C2/C3: Contabilidad sigue siendo solo de CEO y Owner, y el resto del equipo sigue abriendo y siguiendo casos.

## Specs
- **D1 Devoluciones en Contabilidad.** "quiero que devoluciones este dentro de contabilidad"
  - Contabilidad muestra una sección Devoluciones al final de la misma página (sin pestañas): casos pendientes primero, filtro de estado persistido, 3 casos y luego de a 10, botón "Nueva devolución" y el mismo detalle en pop-up (seguimiento, decisión y pago solo CEO).
  - CEO y Owner ya no ven "Devoluciones" como sección aparte en el menú; si abren /devoluciones llegan a Contabilidad.
  - Quien no tiene Contabilidad (admin) conserva su página Devoluciones con los mismos casos: no gana acceso al dinero (la base lo sigue impidiendo) ni pierde el que tenía.

## Tasks
- [x] D1-T1 [D1] Sección Devoluciones en Contabilidad, menú y redirección
  - Files: src/modules/devoluciones/Devoluciones.tsx, src/modules/contabilidad/Contabilidad.tsx, src/shell/FloatingMenu.tsx, tests
  - UI: impeccable (Operate, refinamiento). Capturas 390/1440, claro/oscuro.

## Verification
- npm test, npx tsc -b, npm run lint; arnés QA 390/1440 claro/oscuro

## Log
- 2026-12-05 L1 D1-T1 RED 7 (menú del Owner/CEO con Devoluciones aparte; sin sección Devoluciones en Contabilidad; DevolucionesSection inexistente; /devoluciones sin redirección; sin 3+10). GREEN: useRefunds + RefundCases compartidos; DevolucionesSection (título, conteo de pendientes, «Nueva devolución», filtro persistido, 3 y luego de a 10) al final de Contabilidad; menú oculta Devoluciones a quien tiene Contabilidad (hideIf); /devoluciones redirige a Contabilidad para CEO/Owner; el admin conserva su página. .books-block a CSS global (guardia cssScope). QA 390/1440 claro/oscuro. App 81/81, BD 71/71 (en paralelo completo la BD agota el tiempo de arranque de PGlite; por separado pasa).
