# Filtro de fecha y sede en una sola barra

## Objective
"quiero que juntes el filtro de fecha y de sede. Podrían quedar mejor juntos y reducir el uso de ese espacio en vertical. Haz el arreglo para todos los menus que tengan eso." Hoy, en el celular, la sede ocupa un segundo renglón bajo el día/mes (Agenda y Contabilidad), y en escritorio queda lejos, al otro extremo. Inventario solo filtra por sede (no tiene fecha), así que no cambia.

## Specs
- **S1 Una sola barra.** Agenda (día) y Contabilidad (mes) muestran en un solo renglón, como un único control: flecha anterior, la fecha, flecha siguiente, un separador y la sede. Igual en celular (390 px) y escritorio, sin desbordarse; en escritorio la barra queda junta (no estirada de borde a borde).
- **S2 Fecha compacta y tocable.** La fecha se lee corta ("Dom 6 dic" en Agenda, "Dic 2026" en Contabilidad; el título de la página ya trae la fecha completa). Tocarla abre el selector nativo de fecha/mes. Las flechas cambian de día/mes como hoy. Se mantienen los nombres accesibles actuales: "Día anterior", "Día siguiente", "Elegir día", "Mes anterior", "Mes siguiente", "Elegir mes" y el combo "Sede".
- **S3 Un solo componente.** Agenda y Contabilidad usan el mismo componente compartido; lo persistido (fecha en sesión, mes y sede) sigue igual.

## Tasks
- [x] T1 [S1, S2, S3] Componente compartido de fecha y sede en una barra, usado por Agenda y Contabilidad
  - Files: src/ui/PeriodSedeBar.tsx, src/ui/periodSedeBar.css, src/ui/PeriodSedeBar.test.tsx, src/modules/agenda/Agenda.tsx, src/modules/contabilidad/Contabilidad.tsx, src/modules/contabilidad/contabilidad.css, src/index.css
  - Test: src/ui/PeriodSedeBar.test.tsx
  - Risk: item 6 (aspecto visual: Claude revisa capturas 390/1024/1440 claro/oscuro)
  - UI: impeccable layout

## Verification
- npm test, npx tsc -b, npm run lint, npm run build
- Capturas 390/1024/1440 claro/oscuro de Agenda y Contabilidad

## Log
- 2026-12-06 L1 Usuario: "quiero que juntes el filtro de fecha y de sede. Podrían quedar mejor juntos y reducir el uso de ese epscio en vertical. Haz el arreglo para todos los menus que tengan eso."
- 2026-12-06 T1 partial: RED `npm test` falló antes de implementar (observado); alcance EXCEDIDO; Riesgo: item 6 (aspecto visual: Claude revisa capturas 390/1024/1440 claro/oscuro); BLOQUEOS: GREEN no observado: `npm test` sigue fallando tras una corrección (status: partial) | Fuera del alcance de T1: src/modules/clientes/ClienteDialog.tsx | Verificación con fallos
- 2026-12-06 L2 T1: el worker del MCP escribió el test (RED observado: el componente no existía) y se quedó sin cupo de Gemini antes de implementar; se descartó su cambio fuera de alcance (ClienteDialog) y Claude implementó con ODD. GREEN: src/ui/PeriodSedeBar.tsx (flechas, fecha corta «Dom 6 dic»/«Dic 2026» que abre el selector nativo, separador y sede en un solo control de un renglón; nombres accesibles iguales) usado por Agenda y Contabilidad; se borran las reglas .day-bar. Capturas 390/1024/1440 claro/oscuro: en el celular la sede se cortaba («Todas las …»); la columna de fecha pasa a ajustarse a su texto y la sede se lee entera. App 197/197, tsc y lint ok.
