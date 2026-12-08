# Estándares de UI · Agenda Girardi

Reglas del usuario para toda la app. Revisar cada cambio contra ellas, con capturas reales a 390 px y 1440 px, en claro y oscuro (skill impeccable).

1. **Un solo motion.** Tokens en `src/index.css` (`--dur` 200 ms, `--ease` ease-out exponencial, `--rise` 8 px). Lo que entra usa `.enter` o va dentro de un contenedor `[data-motion]`. No crear tiempos propios.
2. **Toggles, nunca checkboxes.** Todo on/off usa `<Toggle>` (`src/ui/Toggle.tsx`, `role="switch"`).
3. **Pop-ups en el lugar.** Las acciones abren `<Modal>` (`src/ui/Modal.tsx`): hoja inferior en el celular, centrado en escritorio, salida con fade. Nunca se navega a otro menú. Si sirve ir a otro lado, el pop-up termina con un enlace secundario (`more`): "Para más información, ver … en <Menú> →".
4. **Una página, sin pestañas.** Cada sección muestra todo apilado. Los historiales muestran los 3 últimos, luego "Mostrar más" (+10).
5. **Estado persistido.** `usePersisted(key, inicial, 'local' | 'session')` (`src/lib/persist.ts`): preferencias en local; fecha, búsqueda e historial expandido en session.
6. **Sin eyebrow sobre los títulos.** El título habla solo (`<Page>` en `src/shell/Page.tsx`).
7. **Crear desde el "+".** Cada módulo registra su pop-up de creación en `src/shell/createRegistry.ts`; el menú flotante lo filtra por rol (`createOptions`).
8. **Pulgar primero.** Objetivos de 48 px como mínimo, texto base de 16 px, iconos lucide de trazo 1.75 y horas con numerales tabulares (`.num`).
9. **Tema.** Claro por defecto; oscuro o automático (como el teléfono) desde Ajustes (`src/lib/theme.ts`).
10. **Estilos compartidos en CSS global.** Una clase que usa más de un módulo vive en `src/index.css`, `src/ui` o `src/shell` (los módulos cargan perezosos). Lo vigila `tests/cssScope.test.ts`.
11. **Color del servicio como punto**, nunca como franja lateral en una tarjeta redondeada.
12. **Blanco, azul y dorado.** Fondo blanco, texto y acciones en azul; el dorado (`--gold`, `--gold-line`, `--ornament`) solo en adornos: filete con rombo bajo el título, filete de los títulos de sección (`.books-block__title`), anillo del menú flotante, marco de la giftcard, íconos de Ajustes. Nunca texto dorado (lo vigila `tests/paleta.test.ts`).
13. **Renglones, no tarjetas.** Las listas son renglones a todo el ancho separados por un filete (`index.css`, bloque «Renglones del libro»); los estados son punto + texto (`.chip` con `--dot`), sin píldora de color.
14. **Serif para títulos.** `var(--serif)` (Cormorant Garamond autoalojada) en títulos de página, sección y pop-up y en la hora de la cita; nunca en datos de una línea con números (RUT, montos de fila).
