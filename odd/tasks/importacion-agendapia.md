# Importación desde Agendapia: contactos fusionados y citas asociadas

## Objective
Traer a Agenda Girardi todos los contactos de Agendapia, fusionando duplicados, y luego todas sus citas asociadas a esos contactos. Los datos reales nunca pasan por el repositorio (es público): el script y los archivos viven en una carpeta privada del computador.

## Specs
- **I1 Contactos.** "Me interesa mínimo los contactos primero. Fusionando duplicados y todo eso." Todos los clientes de Agendapia se crean en `clients`. Se fusionan los que son la misma persona: mismo correo; mismo teléfono y mismo primer nombre; mismo RUT y mismo primer nombre; mismo nombre completo sin teléfono, correo ni RUT que se contradigan. Homónimos con datos distintos quedan separados. La ficha fusionada toma los datos del contacto con más citas y completa lo que falte con los otros. Un RUT inválido o repetido entre personas distintas no se guarda como RUT (queda en notas).
- **I2 Citas.** "Después todas las citas y asocia las citas a los contactos." Cada cita (sin bloqueos de agenda) se crea con su contacto fusionado, servicio, sede, horario, estado, precio, medio de pago y nota. Servicios antiguos que ya no están en el catálogo se crean inactivos. Todas las agendas (Nicole y las agendas por ciudad) quedan con Nicole Vollaire (decisión del usuario). Las completadas suman su ingreso en Contabilidad.
- **I3 Citas cruzadas.** Decisión del usuario: "Permitir cruces". La base deja de bloquear dos citas vigentes del mismo profesional en horarios que se cruzan; al agendar, "Nueva cita" avisa del cruce y pide confirmar ("Agendar igual").
- **I4 Trazabilidad.** Cada contacto, cita y servicio importado guarda su ID de Agendapia en `import_links` (solo service_role; el equipo no la lee ni la escribe), para poder volver a sincronizar sin duplicar.

## Tasks
- [x] I-T1 [I3, I4] Base: quitar el anti-choque, tabla privada import_links
  - Files: supabase/migrations/20261204000014_importacion.sql, supabase/tests/citas.test.ts, supabase/tests/importacion.test.ts
- [x] I-T2 [I3] Aviso de cruce en Nueva cita ("Agendar igual")
  - Files: src/modules/agenda/CitaDialog.tsx, src/modules/agenda/Agenda.test.tsx
  - UI: impeccable (Operate). Capturas 390/1440, claro/oscuro.
- [x] I-T3 [I1, I2] Exportación, fusión e importación (script privado fuera del repo, con OK del usuario)

## Verification
- npm test, npx tsc -b, npm run lint
- Conteos en producción: contactos fusionados, citas, vínculos, ingresos de citas completadas

## Log
- 2026-12-04 L1 I-T1 RED: 3 (cruce rechazado por appointments_no_overlap; import_links inexistente). GREEN: se quita el anti-choque (índice por profesional y hora para el aviso), import_links (source/entity/external_id → local_id) con RLS y privilegios solo para service_role. BD 71/71.
- 2026-12-04 L2 I-T2 RED: 2 (sin aviso de cruce). GREEN: "Nueva cita" consulta las citas vigentes del profesional que se cruzan con el horario; si hay, muestra el aviso (hora y cliente) y el botón pasa a "Agendar igual"; cambiar profesional, día, hora o servicio vuelve a revisar. QA 390/1440 claro/oscuro: corregido el pop-up que en pantallas bajas dejaba el botón fuera (max-height con % sin alto definido; ahora 92dvh y cuerpo con min-height 0). npm test 155/155.
- 2026-12-04 L3 I-T3: exportación con sesión propia de Agendapia (2.276 contactos, 924 citas sin bloqueos) a una carpeta privada fuera del repo. Fusión: 13 por teléfono + primer nombre, 2 por RUT + primer nombre, 85 por nombre completo sin datos que se contradigan → 2.176 contactos; 53 homónimos con datos distintos quedan separados. 29 servicios antiguos creados inactivos. Ensayo en producción con rollback (0 errores) y luego importación en una sola transacción: 2.176 contactos, 924 citas (924 con contacto), 3.229 vínculos, 65 ingresos de citas completadas en Contabilidad.
