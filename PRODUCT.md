# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Vite + React 19 + TypeScript SPA, Supabase (Postgres con RLS, Auth con contraseña y MFA TOTP para el CEO, Storage, Edge Functions, Realtime), Netlify (agenda.esteticagirardi.com). Instalable como PWA. Elegido con el usuario.

## Users
- El CEO (dueño de Girardi Clínica): agenda, atiende el inbox, administra todo y gestiona usuarios y la conexión con Meta.
- Nicole Vollaire (rol "owner", antes "nicole"; la madre del CEO): agenda, ve y completa fichas clínicas, responde el inbox, contabilidad; ve servicios e inventario sin editarlos.
- Admins invitados por el CEO: todo menos usuarios/permisos y Meta.
Uso principal: desde el celular, dentro de la clínica, durante el día, entre atenciones, con buena luz.

## Product Purpose
App personal (no se vende) para agendar en Girardi Clínica. Al abrirla se ve la agenda de hoy en lista. Reúne clientes con ficha clínica completa, servicios con sus insumos, inventario por sede e inbox de WhatsApp, Instagram y Facebook. Éxito: agendar rápido desde el teléfono y tener la información del cliente a mano.

## Positioning
Hecha a la medida de una clínica estética con 6 sedes (Antofagasta, Calama, Arica, Iquique, La Serena, Santiago): la ficha clínica y el consumo de insumos viven en la misma cita.

## Operating Context
- Se abre muchas veces al día en el teléfono para mirar y crear citas.
- El menú flotante abre el resto de las secciones; su botón "+" crea citas (lo principal), clientes, servicios, etc., según el rol.
- Las acciones abren un pop-up en el lugar, sin navegar a otro menú.
- Comparte dominio con la landing esteticagirardi.com.

## Capabilities and Constraints
- Datos de salud sensibles (Ley 20.584, Ley 21.719): MFA obligatorio para el CEO (el resto entra con contraseña, decisión del usuario), sin registro público, evoluciones append-only y registro de accesos a la ficha.
- Repo público: nunca datos reales ni secretos.
- Pendiente: la app de Meta (verificación y revisión) para recibir mensajes de clientes reales.

## Brand Commitments
- Hereda la identidad de la landing esteticagirardi.com (decisión del usuario, 2026-12-03): azul #2c56a3 (hover #1f3d79), celeste #41abe2, fondo #f4f7fc, texto #15233f / #526182, bordes #d3e0f2; Inter para el texto (la landing usa Cormorant Garamond solo en titulares de marketing).
- Reglas del usuario para toda UI: un único motion estándar; toggles en vez de checkboxes; pop-ups en el lugar; una sola página sin pestañas; historiales con los 3 últimos más "Mostrar más"; estado de UI persistido; sin etiquetas eyebrow sobre los títulos.

## Evidence on Hand
No hay logo vectorial de la clínica en el repo de la landing (solo fotos en public/images). No inventar clientes, precios ni servicios reales: los datos de demostración van rotulados como QA.

## Product Principles
1. Agendar primero: la cita está siempre a dos toques.
2. La seguridad de la ficha va por delante de la comodidad.
3. Todo visible en una página: nada escondido tras pestañas.
4. Hecha para el pulgar: objetivos grandes, alcanzables con una mano.

## Accessibility & Inclusion
Lectura cómoda para todas las edades (Nicole incluida): texto base de 16 px o más, contraste AA y objetivos táctiles de 48 px.
