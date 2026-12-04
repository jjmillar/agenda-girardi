# Auditoría y pulido con impeccable (refinamiento, sin cambiar el mundo visual)

## Objective
"Hace una auditoría y rediseño con la skill impecable. Me gusta mucho el diseño de ahora, pero mejóralo con impecable." Refinamiento: se conserva la identidad (azul clínico, Inter, hojas blancas con borde fino, lista por hora, menú flotante) y se corrigen los defectos de la auditoría.

## Audit (2026-12-04) · 15/20 (Good)
| Dimensión | Nota | Hallazgo |
|---|---|---|
| Accesibilidad | 3 | Toggle apagado 1,6:1 (WCAG 1.4.11 pide 3:1); chevron del select en oscuro ~2,5:1 |
| Rendimiento | 4 | Rutas perezosas, motion solo transform/opacity |
| Temas | 3 | Colores fijos (sombra del segmentado, thumb, badge); scrollbars sin tema |
| Responsivo | 3 | Cabecera de la ficha corta "· Isapre" en otra línea |
| Integridad | 2 | `.mini-list` y `.field-error` viven en clientes.css: sin estilo en Inventario, Servicios, Ajustes e Inbox si no se pasó antes por Clientes (P1). Franja lateral de color en la cita (ban de craft-floor) |

## Specs
- **P1 Estilos compartidos globales.** Toda clase usada por más de un módulo vive en CSS global (index.css / ui / shell), no en el CSS de un módulo perezoso.
- **P2 Contraste de controles.** Toggle apagado ≥ 3:1 contra su fondo; chevron del select legible en claro y oscuro.
- **P3 Cita sin franja lateral.** El color del servicio pasa a un punto junto al servicio (como en Servicios); el borde de la tarjeta es completo y uniforme.
- **P4 Movimiento reducido con intención.** Con "reducir movimiento" se mantienen los fundidos (el cambio de estado se ve) y se quita el desplazamiento y el pulso del esqueleto.
- **P5 Superficies del navegador.** Scrollbars con colores del tema; colores fijos a tokens.
- **P6 Cabecera de la ficha.** Edad, RUT y previsión no se cortan a mitad: cada dato salta de línea entero.
- **P7 Texto pequeño.** Horas de término y metadatos de mensajes ≥ 13–14 px.

## Tasks
- [x] PI-T1 [P1–P7] Pulido
  - Files: src/index.css, src/ui/toggle.css, src/modules/*/*.css, src/modules/agenda/Agenda.tsx, src/modules/clientes/FichaSheet.tsx, tests/cssScope.test.ts
  - UI: impeccable audit + polish (Operate). Capturas 390/1440, claro/oscuro.

## Verification
- npm test, npx tsc -b, npm run lint; arnés QA con AUDIT=1 (toques, contraste, texto pequeño)

## Log
- 2026-12-04 L1 PI-T1 RED: 3 (7 usos de clases definidas en el CSS de otro módulo: .mini-list en Inventario/Servicios, .field-error en Inbox, .day-bar en Contabilidad; toggle apagado con --border-strong; border-left en la cita). GREEN: .mini-list, .field-error y .day-bar a index.css; toggle apagado color-mix(muted 70%) ≈ 3,3:1 claro / 4,4:1 oscuro; chevron del select como token por tema; punto de color del servicio en vez de franja lateral; movimiento reducido conserva fundidos y quita desplazamientos y pulsos; scrollbar-color, --shadow-sm, --on-accent; cabecera de la ficha sin cortar datos; textos pequeños a 13–14 px. QA AUDIT=1: 0 fallos de contraste, sin toques < 40 px salvo los círculos de color (38 px, separados: cumple WCAG 2.5.8). npm test 158/158.
