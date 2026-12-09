# UI blanco, azul y dorado (rediseño sin tarjetas de Bootstrap)

## Objective
"quiero que hagamos una auditoria y mejora en el ui del sistema. No me gustan esas tarjetas pk parece bootstra. Ocupa impecable, la skill, para mejorar la ui, además que los colores me gustaria que fueran blancos, azul, y dorado. Dorado en menor proporcion por temas de letras, mas por adornos."

## Audit (2026-12-08, impeccable, Operate)
| Hallazgo | Dónde |
|---|---|
| Cada fila es una caja blanca con borde celeste y radio 14 px, separada de la siguiente: la "tarjeta de Bootstrap" | Agenda, Clientes, Servicios, Inventario, Inbox, Movimientos, Devoluciones, Giftcards, Ajustes |
| Estados como píldoras de fondo pastel (badge de Bootstrap) | chips de cita, devolución, giftcard, stock bajo |
| Vacíos en caja punteada y el texto pegado al botón | `.empty` (gap solo en agenda.css) |
| Fondo gris azulado y celeste como acento: paleta sin dorado | tokens de index.css |
| Títulos en la misma sans que el cuerpo: sin voz de marca | `.page__title`, `.modal__title` |

## Direction
Mundo: **libro de citas de la clínica**. El fondo es papel blanco; el texto y las acciones van en azul tinta; el dorado se usa solo en filetes y adornos, nunca en el texto. Las listas son renglones sobre el papel, separados por una línea fina, y no cajas. Movimiento característico: el **filete dorado con rombo** bajo cada título de página y en los títulos de sección, que también enmarca la giftcard. Para los títulos se usa Cormorant Garamond, la serif de la landing; el cuerpo sigue en Inter, a 16 px o más. Los controles siguen siendo los estándar. Se conservan la navegación, el menú flotante, los pop-ups en el lugar, el motion y los toggles.

## Specs
- **U1 Paleta.** Claro: fondo y superficies blancos; texto azul tinta; primario azul profundo; dorado (`--gold`, `--gold-line`) solo en bordes, filetes, adornos e íconos decorativos, nunca como color de texto; sin celeste. Oscuro: tinta azul noche con dorado más claro. Contraste AA en texto, y 3:1 en íconos y bordes de control.
- **U2 Listas sin tarjetas.** Las filas de las listas (cita, cliente, servicio, stock, conversación, movimiento, devolución, giftcard, ajustes) no tienen caja propia: van a todo el ancho, separadas por una línea fina, con un tinte al pasar el mouse o tocar. En escritorio se reparten en columnas con el mismo renglón.
- **U3 Estados sin píldora.** Un estado es un punto de color seguido del texto, sin fondo pastel.
- **U4 Voz serif.** Los títulos de página, de sección y de pop-up usan Cormorant Garamond (autoalojada, sin CDN: la CSP sigue igual), y la hora de la cita usa numerales tabulares de la misma serif.
- **U5 Adornos dorados.** El filete con rombo va bajo el título de página; los títulos de sección llevan un filete dorado hasta el borde; la giftcard tiene un marco dorado fino; el anillo y el punto del menú flotante son dorados.
- **U6 Vacíos.** Sin caja punteada: rombo dorado, texto y acción, con aire entre ellos, en todas las pantallas.

## Tasks
- [x] UI1 [U1–U6] Tokens, fuente serif, listas en renglones, estados con punto, adornos dorados y vacíos
  - Files: package.json, package-lock.json, app/layout.tsx, src/index.css, src/shell/page.css, src/shell/floating-menu.css, src/ui/*.css, src/modules/*/*.css, src/auth/auth.css, tests/paleta.test.ts, docs/ui-standards.md, PRODUCT.md
  - Test: tests/paleta.test.ts
  - UI: impeccable audit + redesign (Operate). Capturas 390/1440, claro/oscuro.

## Verification
- npm test, npx tsc --noEmit, npm run lint, npm run build
- Capturas 390/1440 claro/oscuro de agenda, detalle, clientes, ficha, servicios, giftcards, inventario, inbox, contabilidad, ajustes, menú, login y vacíos; consola sin violaciones de CSP

## Log
- 2026-12-08 L1 Usuario: (Objective, textual).
- 2026-12-08 UI1 completed: RED observado (tests/paleta.test.ts: 14 de 15 fallaban: fondo no blanco, sin dorado, 9 filas con caja, chips con fondo, sin serif, vacío punteado). GREEN 15/15: tokens papel/tinta/dorado en claro y oscuro, Cormorant Garamond autoalojada, renglones con filete (CSS compartido en index.css), estados punto + texto, filete con rombo bajo el título y en vacíos, filetes dorados en secciones, el resumen de Contabilidad y los pop-ups, anillo dorado del menú, marco dorado de la giftcard, íconos dorados en Ajustes, theme-color #ffffff. En celulares de menos de 480 px la marca queda solo con el logo (el título serif chocaba con ella). La serif se limita a los títulos: los datos de la cabecera de la ficha siguen en Inter. Aparte, se corrigió tests/sw.test.ts, que seguía pidiendo /assets de Vite. npm test 232/232, tsc, lint, next build ok. impeccable: capturas next start 390 claro/oscuro (agenda, detalle, clientes, ficha, servicios, giftcard, inventario, inbox, contabilidad, ajustes, menú, vacío, login) y 1440 claro/oscuro (agenda, clientes, contabilidad, ajustes), 0 violaciones de CSP.
- 2026-12-08 L2 Usuario eligió «Deploy de rama»: allowed_branches main + ui-blanco-azul-dorado; https://ui-blanco-azul-dorado--agenda-girardi.netlify.app ready (6d1f03e): CSP con nonce, HSTS, Cormorant servida desde el propio origen; login y agenda claro/oscuro sin errores ni violaciones. Pendiente: OK del usuario para merge a main; después, allowed_branches vuelve a [main].

- L3 (2026-12-09): OK del usuario ("publícala en producción"). Fast-forward de `main` a 4e5676a y push; deploy de producción `ready`. https://agenda.esteticagirardi.com responde 200 con CSP con nonce y HSTS, el manifest tiene theme_color `#ffffff` y el login muestra el diseño nuevo. Netlify `allowed_branches` volvió a `["main"]` y se borró la rama `ui-blanco-azul-dorado`.

## U7 · Marca y letras alineadas (2026-12-09)

Pedido: "arregla el logo y letras que estan feos, las letras deproporcionadas y todo eso desalineado".

- [x] UI2: marca en fila propia arriba (logo 22×26 + "Agenda Girardi" serif 1.375rem), en el borde izquierdo del título. Ya no flota en la esquina ni lleva relleno para esquivarla.
- [x] La serif queda solo en títulos. Horas, montos (Resultado, giftcard) e iniciales usan Inter. Las filas de la agenda se alinean por línea base (hora, nombre y estado).
- [x] Cifras de caja alta en títulos serif: el 7 y el 4 de Cormorant ya no bajan de la línea.
- [x] En escritorio, las acciones de la cabecera quedan a la altura del título.
- Verificación: RED de los tests U7 observado; GREEN con 235/235 tests, tsc, lint y next build. Capturas a 390 y 1440 en claro y oscuro de agenda, clientes, contabilidad y giftcard.

## U8 · Barra lateral en escritorio (2026-12-09)

Pedido: "quiero que solo en la version desktop, el menu sea una barra lateral".

- [x] UI3: desde 1024px, barra lateral fija de 264px sobre papel blanco: marca con filete dorado, botón "Crear" con anillo dorado y menú flotante en el lugar (no mueve las secciones), y secciones con la actual teñida en azul e ícono dorado. La marca de la cabecera no se repite en escritorio.
- [x] En celular y tableta (bajo 1024px) todo sigue igual, con el botón flotante. Las secciones y las opciones de crear se comparten desde `src/shell/nav.ts`, con los mismos permisos por rol.
- Verificación: RED observado (SideNav no existía); GREEN con 239/239 tests, tsc, lint y next build. Capturas a 1440 en claro y oscuro (agenda, contabilidad, menú Crear abierto), 1024 (clientes) y 390 (clientes con el botón flotante).

- L4 (2026-12-09): OK del usuario ("sí, publícala en producción"). Fast-forward de `main` a f593683 (U7 + U8) y push; deploy de producción `ready`, responde 200 con CSP y HSTS. Captura de escritorio contra producción: barra lateral con Clientes marcado. Rama `ui-tipografia-alineada` borrada.
