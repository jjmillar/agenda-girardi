# Giftcards: venta, entrega y canje en el CRM

## Objective
"agrega a servicios la posibilidad de crear y vender giftcards, incluyendo todo el proceso logistico que implica usarrlo en el crm". Una giftcard es un saldo en pesos que alguien compra para sí o para regalar; la clínica cobra al venderla, se la entrega a quien la recibe (correo e imprimible) y se descuenta del saldo cuando se completa una cita pagada con ella. Todo con trazabilidad (quién vendió, cada canje, saldo, vencimiento) y sin contar el dinero dos veces en Contabilidad. Publicación (migraciones, función gift-card-email, merge) al final, con OK del usuario.

## Specs
- **S1 Giftcard de monto con saldo.** Decisión del usuario: "Monto con saldo (Recommended)". Una giftcard tiene un monto inicial en CLP (entre $5.000 y $2.000.000) y un saldo; se usa en cualquier servicio, en una o varias citas, hasta agotarlo. Al venderla se puede tomar el precio de un servicio activo como monto sugerido. Código único generado por la base (formato GG-XXXX-XXXX, alfabeto sin caracteres ambiguos), en mayúsculas; se busca sin importar mayúsculas ni guiones.
- **S2 Vigencia de 12 meses.** Decisión del usuario: "12 meses (Recommended)". Vence 12 meses después de la venta (fecha visible en la tarjeta, el correo y el CRM). Vencida no se canjea; solo el CEO puede extender la fecha, con motivo.
- **S3 Venta.** Todo el equipo (CEO, Owner, admin) vende: monto, quien compra (cliente existente o nombre, teléfono y correo), a quién va (nombre y correo opcional; si no, a quien compra), mensaje opcional (≤300), sede, medio de pago (efectivo, débito, crédito, transferencia u otro) y si se envía por correo. Queda quién la vendió y cuándo. Estados: Activa, Agotada (saldo 0), Vencida, Anulada.
- **S4 Contabilidad: ingreso al vender.** Decisión del usuario: "Ingreso al venderla (Recommended)". Al vender se registra un ingreso de categoría "Giftcards" (origen giftcard) con su sede, fecha y medio de pago. Una cita pagada con giftcard solo suma como ingreso de "Citas" la parte que no cubrió la giftcard; si la giftcard cubre todo, la cita no suma ingreso. Anular la giftcard anula su ingreso.
- **S5 Canje en la cita.** Al completar una cita se puede "Pagar con giftcard": se escribe el código, se ve saldo y vencimiento, y se descuenta lo menor entre el saldo y el precio de la cita; el resto se paga con el medio elegido. La base valida (activa, no vencida, saldo suficiente para lo aplicado) y descuenta con bloqueo de fila (dos canjes simultáneos no dejan saldo negativo). Si la cita deja de estar completada, el monto vuelve al saldo. Cada venta, canje, devolución de saldo, extensión y anulación queda en el historial de la giftcard con autor y fecha.
- **S6 Entrega por correo e imprimible.** Decisión del usuario: "Correo + imprimible (Recommended)". Si se elige, al vender se envía por correo a quien la recibe (o a quien compra) desde agenda@esteticagirardi.com vía Resend: código, monto, vencimiento, mensaje, a nombre de quién, cómo usarla y las políticas de reserva. Una vez por giftcard; el CEO puede reenviarla. Además, una versión para imprimir (vista de impresión) y un botón para compartir por WhatsApp con el texto de la giftcard.
- **S7 Anular y extender solo el CEO.** El CEO anula una giftcard sin canjes, con motivo (se anula su ingreso), y extiende su vencimiento con motivo. Nada se borra.
- **S8 Giftcards en Servicios.** "agrega a servicios": la página Servicios suma una sección Giftcards (misma página, sin pestañas): "Vender giftcard", buscador por código o nombre, filtro de estado persistido, lista de 3 y luego de a 10, y detalle en pop-up en el lugar (saldo, vencimiento, compradora, destinataria, historial 3 + 10, imprimir, WhatsApp, reenviar/anular/extender según rol). El "+" del menú ofrece "Giftcard".

## Tasks
- [x] T1 [S1, S2, S3, S4, S7] Base: giftcards, historial, venta con ingreso, anular y extender (solo CEO), RLS
  - Files: supabase/migrations/20261206000015_giftcards.sql, supabase/tests/giftcards.test.ts
  - Test: supabase/tests/giftcards.test.ts
  - Run: npx vitest run supabase/tests/giftcards.test.ts
  - Risk: item 1 (migración en producción), item 2 (permisos y dinero: RLS, security definer, ingreso contable)
- [x] T2 [S4, S5] Base: canje al completar la cita, devolución al deshacer, ingreso de la cita solo por lo no cubierto
  - Files: supabase/migrations/20261206000016_giftcards_canje.sql, supabase/tests/giftcards_canje.test.ts
  - Test: supabase/tests/giftcards_canje.test.ts
  - Run: npx vitest run supabase/tests/giftcards_canje.test.ts
  - Risk: item 1 (migración), item 4 (canjes simultáneos sobre el mismo saldo)
- [x] T3 [S6] Correo de giftcard: claim/release en la base, Edge Function gift-card-email y plantilla pura
  - Files: supabase/migrations/20261206000017_giftcards_correo.sql, supabase/functions/gift-card-email/index.ts, supabase/functions/gift-card-email/template.ts, tests/giftCardEmail.test.ts, supabase/tests/giftcards_correo.test.ts
  - Test: tests/giftCardEmail.test.ts
  - Run: npx vitest run tests/giftCardEmail.test.ts supabase/tests/giftcards_correo.test.ts
  - Risk: item 2 (secreto de Resend solo en la función; una vez por giftcard), item 3 (contrato con Resend)
- [x] T4 [S1, S2, S3, S6, S7, S8] UI: sección Giftcards en Servicios, vender, detalle, imprimir, WhatsApp, acciones del CEO, "+" Giftcard
  - Files: src/modules/servicios/Servicios.tsx, src/modules/servicios/Giftcards.tsx, src/modules/servicios/GiftcardDialog.tsx, src/modules/servicios/giftcards.ts, src/modules/servicios/servicios.css, src/modules/servicios/Giftcards.test.tsx, src/auth/permissions.ts, src/auth/permissions.test.ts, src/shell/FloatingMenu.tsx, src/shell/FloatingMenu.test.tsx, src/AppMain.tsx
  - Test: src/modules/servicios/Giftcards.test.tsx
  - Risk: item 6 (aspecto visual: Claude revisa capturas 390/1440 claro/oscuro)
  - UI: impeccable craft
- [ ] T5 [S4, S5] UI: "Pagar con giftcard" al completar la cita y origen Giftcard en Contabilidad
  - Files: src/modules/agenda/Agenda.tsx, src/modules/agenda/Agenda.test.tsx, src/modules/agenda/agenda.css, src/modules/contabilidad/Contabilidad.tsx, src/modules/contabilidad/types.ts, src/modules/contabilidad/Contabilidad.test.tsx
  - Test: src/modules/agenda/Agenda.test.tsx
  - Risk: item 6 (aspecto visual: Claude revisa capturas 390/1440 claro/oscuro)
  - UI: impeccable craft

## Verification
- npm test (app), npx vitest run supabase/tests --maxWorkers=3, npx tsc -b, npm run lint, npm run build
- Capturas con el arnés 390/1440 claro/oscuro: Servicios con giftcards, venta, detalle, impresión, canje en la cita
- Publicación (migraciones, función gift-card-email, merge) solo con OK del usuario

## Log
- 2026-12-06 L1 Usuario: "agrega a servicios la posibilidad de crear y vender giftcards, incluyendo todo el proceso logistico que implica usarrlo en el crm"
- 2026-12-06 L2 Decisiones del usuario: tipo "Monto con saldo (Recommended)"; vigencia "12 meses (Recommended)"; contabilidad "Ingreso al venderla (Recommended)"; entrega "Correo + imprimible (Recommended)".
- 2026-12-06 T1 partial: RED `npx vitest run supabase/tests/giftcards.test.ts` falló antes de implementar (observado); alcance ok; Riesgo: item 1 (migración en producción), item 2 (permisos y dinero: RLS, security definer, ingreso contable); BLOQUEOS: En RED el worker tocó archivos que no son el test: supabase/migrations/20261206000015_giftcards.sql | GREEN no observado: `npx vitest run supabase/tests/giftcards.test.ts` sigue fallando tras una corrección (status: partial) | Verificación con fallos
- 2026-12-06 L3 T1: el worker del MCP volvió a quedarse sin cupo de Gemini (tokens por minuto) y dejó una migración con defectos (estado guardado que no vence solo, sobrecargas de extend_gift_card). Se descartó y Claude escribió la tarea con ODD, como el usuario eligió ante el mismo bloqueo. RED 8/8 (funciones inexistentes). GREEN: gift_cards (código GG-XXXX-XXXX con pgcrypto y alfabeto sin ambiguos, saldo 0..monto, vence a 12 meses en fecha de Chile), gift_card_movements append-only, sell_gift_card (solo equipo; valida monto, medio, nombre y correo; toma datos del cliente; reintenta código; movimiento venta + ingreso «Giftcards» origen giftcard), void_gift_card y extend_gift_card solo CEO con MFA y motivo, void_accounting_entry rechaza origen giftcard; sin escritura directa para el equipo; RLS lectura para el equipo. BD 79/79.
- 2026-12-06 L4 T2 (Claude, mismo motivo que L3): RED 7/7 (columnas gift_card_id/gift_card_amount inexistentes). GREEN: appointments.gift_card_id/gift_card_amount (par coherente), trigger before appointments_giftcard: solo descuenta al entrar a completada con bloqueo de fila (valida anulada, vencida, saldo, precio), congela el canje mientras siga completada, devuelve al saldo al deshacer (movimiento devolucion_saldo), y no reserva nada en citas sin completar ni al crear; appointments_income cobra solo precio − giftcard y anula el ingreso si la giftcard cubre todo. BD 86/86.
- 2026-12-06 L5 T3 (Claude): RED (plantilla y claim_gift_card_email inexistentes, 7 fallas). GREEN: claim_gift_card_email (solo equipo; una vez si se pidió envío; reenviar solo CEO; nunca anuladas; a la destinataria o a quien compra), release_gift_card_email solo service_role restaura la marca previa; Edge Function gift-card-email con Resend desde agenda@esteticagirardi.com (secreto solo en la función); plantilla pura con código, monto, vencimiento, mensaje, cómo usarla y políticas, todo escapado. 7/7, tsc y lint ok.
- 2026-12-06 L6 T4 (Claude, impeccable craft-floor leído antes de editar): RED (Giftcards.test.tsx no carga; permisos y «+» sin Giftcard). GREEN 35/35: sección Giftcards en Servicios (resumen activas y saldo por canjear, buscador por código sin guiones o nombre, filtro de estado persistido, 3 + 10), pop-up de detalle en el lugar (tarjeta, saldo, vencimiento, quién compró/para quién, mensaje, quién vendió, correo, historial 3 + 10, imprimir, WhatsApp; CEO: reenviar, extender y anular con motivo), venta con monto sugerido por servicio, cliente opcional, toggles «Es un regalo» y «Enviar por correo», y pantalla de entrega con el código. «+» ofrece Giftcard. Ajustes de archivos: el módulo de reglas se llama giftcardData.ts (en Windows './Giftcards' resolvía a giftcards.ts); .decide/.followup/.pre pasan al CSS global porque ahora los usan devoluciones y giftcards. Capturas 390/1440 claro/oscuro: corregidos el campo de fecha que tapaba «Extender vencimiento», las etiquetas largas en dos columnas (apiladas en el celular) y el contraste de la tarjeta en oscuro (azul de marca fijo, como el correo). App 188/188, tsc y lint ok.
