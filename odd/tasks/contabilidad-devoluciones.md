# Contabilidad, devoluciones, rol Owner y correo de reserva con políticas

## Objective
Sumar y restar el dinero de la clínica en la app: ingresos por citas, gastos e ingresos manuales y el resultado del mes. Gestionar las devoluciones como casos que cualquiera abre, el equipo sigue y solo el CEO resuelve; una devolución pagada se resta en Contabilidad. El perfil "nicole" pasa a llamarse Owner. Al reservar, el cliente recibe un correo de confirmación con las políticas de reserva de la clínica.

## Specs
- **C1 Rol Owner.** "Cambiale el nombre al perfil de nicole y que se llame Owner. Pero seguirá siendo nicole vollaire ella." El rol `nicole` se renombra a `owner` (en la base, la app, la invitación y los textos). Se mantienen sus permisos actuales y se suma Contabilidad (C2).
- **C2 Contabilidad.** "Quiero que agregues un menu de "contabilidad" donde iremos sumando, restando todo." "El ceo y nicole ven todo." Sección Contabilidad, visible y usable solo por CEO y Owner (RLS). Incluye:
  - **Ingresos automáticos por citas.** Al completar una cita se registra un ingreso por su precio, con su sede, fecha y medio de pago (efectivo, débito, crédito, transferencia u otro). Si la cita deja de estar completada, el ingreso se anula. El medio de pago se elige en la cita.
  - **Movimientos manuales.** Gastos e ingresos con categoría, sede (opcional), fecha, medio de pago y nota. Nada se borra: un movimiento equivocado se anula y queda quién y cuándo.
  - **Resumen del mes.** Ingresos, gastos y resultado del mes, comparados con el mes anterior; desglose por categoría; filtro de sede; mes elegido persistido.
- **C3 Devoluciones.** "Agregues una sección de "devoluciones" donde cualquiera pueda crear un caso de devolución, y dentro escribir lo necesario, incluyendo el contacto y el porqué solicita la devolución y si eso es correcto. En la tarjeta tiene que salir quién la crea y toda esa info." "Los admins ven las devoluciones." "La idea es que haya una sección de devoluciones para gestionarlas junto con los admins." Decide: "Solo el CEO".
  - Cualquier rol crea un caso: cliente (opcional, vinculado), contacto (nombre, teléfono, correo), cita (opcional), sede, monto, motivo de la solicitud y detalle.
  - Todo el equipo ve los casos y agrega notas de seguimiento (append-only, con autor y fecha).
  - Solo el CEO marca si corresponde (aprobada) o no (rechazada), con su evaluación, y luego "pagada" con medio y fecha. Al pagarse se registra un gasto de categoría Devoluciones en Contabilidad.
  - La tarjeta muestra contacto, motivo, monto, estado, quién la creó y cuándo, y quién la resolvió.
- **C4 Correo de reserva con políticas.** "Agregaremos las políticas de reserva, para que le lleguen al cliente en los correos de reserva de hora. Sácalos de agendapia." Texto de políticas en la base (editable por el CEO en Ajustes, legible por el equipo). Al crear una cita, si el cliente tiene correo, se le envía una confirmación (servicio, fecha, hora, sede con dirección, profesional) con las políticas, desde agenda@esteticagirardi.com vía Resend. La clave vive solo en secretos de Edge Functions. Se puede desactivar el envío en la cita.

## Tasks
- [x] C1-T1 [C1] Rol owner en base, app, invitación y textos
  - Files: supabase/migrations/20261204000009_owner.sql, src/auth/permissions.ts, supabase/functions/invite-staff/index.ts, tests
  - Test: supabase/tests/base.test.ts, src/auth/permissions.test.ts
- [x] C2-T1 [C2] Base: contabilidad (movimientos, ingreso automático por cita, anulación, RLS CEO/Owner)
  - Files: supabase/migrations/20261204000010_contabilidad.sql, supabase/tests/contabilidad.test.ts
- [x] C3-T1 [C3] Base: devoluciones, notas, decisión y pago solo CEO, gasto al pagar
  - Files: supabase/migrations/20261204000011_devoluciones.sql, supabase/tests/devoluciones.test.ts
- [x] C4-T1 [C4] Base: políticas de reserva (CEO edita, equipo lee)
  - Files: supabase/migrations/20261204000012_politicas.sql, supabase/tests/politicas.test.ts
- [x] C2-T2 [C2] UI Contabilidad (resumen, categorías, movimientos, nuevo movimiento) y medio de pago en la cita
  - UI: impeccable craft (Operate). Capturas 390/1440, claro/oscuro.
- [x] C3-T2 [C3] UI Devoluciones (tarjetas, filtro por estado, detalle con notas, decisión CEO)
  - UI: impeccable craft (Operate). Capturas 390/1440, claro/oscuro.
- [x] C4-T2 [C4] Edge Function booking-email + plantilla + Ajustes "Políticas de reserva" + toggle en la cita
- [ ] C5 Publicación: migraciones, función, secreto RESEND_SEND_KEY, merge (con OK del usuario)

## Verification
- npm test (app + base), npx tsc -b, npm run lint, npm run build
- QA visual con el arnés (390/1440, claro/oscuro) y con la CSP de producción

## Log
- 2026-12-04 L1 C1-T1 RED: tests con rol owner (enum sin owner: tests de BD no arrancan; app sin rol ni etiqueta). GREEN: alter type rename value nicole→owner (filas existentes conservan el valor), permissions/UsuariosSection/invite-staff con owner y etiqueta "Owner". npm test 111/111.
- 2026-12-04 L2 C2-T1 RED 5/5 (tabla inexistente). GREEN: can_accounting() (ceo/owner + mfa_ok), accounting_entries con categorías por tipo, sin update/delete, void_accounting_entry solo manuales, ingreso automático por cita completada (precio, sede, fecha en hora de Chile, medio de pago; se actualiza y se anula si deja de estar completada; uno vigente por cita), appointments.payment_method. BD 56/56.
- 2026-12-04 L3 C3-T1 RED 7/7. GREEN: refunds (contacto, cliente/cita/sede opcionales, monto, motivo, detalle) nace pendiente con autor fijado por la base; refund_notes append-only con autor; el equipo edita solo columnas de datos mientras está pendiente (privilegios por columna + RLS); decide_refund y mark_refund_paid solo CEO (aal2); al pagar, egreso Devoluciones en Contabilidad (uno vigente por caso). BD 63/63.
- 2026-12-04 L4 C4-T1 RED 2/2. GREEN: clinic_settings (una fila: booking_policies ≤8000, booking_email_enabled) leída por el equipo, editada solo por el CEO con autor y fecha fijados por la base. BD 65/65.
- 2026-12-04 L5 C2-T2 + C3-T2 RED: permisos/menú (6 fallos), módulos Contabilidad y Devoluciones inexistentes, medio de pago en la cita. GREEN: acciones accounting/refunds/refunds.decide, menú filtra secciones por rol, opciones Devolución y Movimiento en "+"; Contabilidad (estado de resultados del mes vs anterior, por categoría con barras, movimientos 3+10, anulación con motivo, mes y sede persistidos, ruta solo CEO/Owner); Devoluciones (tarjetas con autor/resolutor, filtro de estado persistido, detalle con contacto, seguimiento append-only, decisión y pago solo CEO, editar mientras está pendiente); medio de pago en la cita, enviado junto con "Completar". QA 390/1440 claro/oscuro: corregido desborde horizontal (columna de .page a minmax(0,1fr)) y mes recortado en escritorio. npm test 139/139.
- 2026-12-04 L6 C4-T2 RED: BD 4 (claim_booking_email inexistente; marca de envío manipulable), plantilla 4, UI 6. GREEN: appointments.confirmation_email_at; claim_booking_email (solo equipo, una vez por cita, solo con correo, cita activa y envío activado; devuelve solo los datos del correo), release_booking_email solo service_role, trigger que impide al equipo borrar/falsear la marca; plantilla pura con escape HTML, hora de Chile y políticas por bloques; Edge Function booking-email (Resend, Idempotency-Key, libera la marca si falla); Ajustes "Políticas de reserva" (CEO edita texto y activa el envío; el resto lee); toggle en Nueva cita. Texto de políticas leído de Agendapia (bookingPreferences.customPolicyMessage) se guarda solo en la base de producción, no en el repo. npm test 152/152.
