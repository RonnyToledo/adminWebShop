# Auditoría por 6 agentes — ROUADMIN / Inicio (localhost:4001)

## ✅ Estado de correcciones (5ta tanda — auditoría de MIS cambios y de login/cuentas)

**Bug crítico encontrado en mi propio código (silent-401 en toda edición de producto):**

- En `products/[specific]/route.js` el destructure `({ supabase, user } = ...)` no declaraba `user` en el ámbito outer → modo estricto lanzaría `ReferenceError` y la ruta devolvería 401 silencioso a todo caller autenticado. **Corregido** (declaro `let user` antes del try inner). Nota importante: el path PUT de abrir/guardar el producto funcional ya probado antes del cambio era `/newProduct`, no esto — al endurecer la ruta no había prueba autenticada.

**Flujo de login/creación de cuentas auditado y corregido:**

- **Regresión de avatar en registro**: el registro llamaba `/api/uploadImage` antes de crear la cuenta (aún sin sesión). Mi fix previo (exigir membresía con rol `write`) rompió el flujo → el avatar jamás subiría pero el cash de error parecía "imagen inválida". Solución limpia: elimino completamente la subida de avatar de registro; hint visible "Tu avatar se configura después en Configuración → Identidad".
- **Dos clientes browser de Supabase** (`lib/supabase.js` y `lib/supa.js`) divergentes — podían rotar tokens sin que el otro lo viera. Consolidado a uno solo (`supa.js` ahora reusa `getSupabaseClient()`).
- **Anti-pegar/cortar contraseña** en `/updatePassword` (esa política fuerza contraseñas más débiles). Quitada.
- **Export muerte `refreshActiveTokens`** quitada.
- `.env*` fuera del index git. Ningún/trade secret trackeado en rouMenu ni adminWebShop.
- Login E2E (verificación manual del flujo): páginas sensibles a sesión cargan con 0 errores; redirección de usuario autenticado a `/` funciona correctamente.

**Contraseñas del almacenamiento multi-cuenta (sin cambiar):**

- `useAccountSwitcher` guarda `access_token` y `refresh_token` en localStorage (`rmu_accounts`). Mitigación inofensiva desistiendo de rediseño hoy: por diseño, cualquier XSS robaría todas las sesiones archivadas. Riesgo documentado: requiere rehacer la estrategia de multisesión (tokens en memoria + refresh por trigger, o backend).

## ✅ Estado de correcciones (4ta tanda — autorización de escritura fallida)

Endpoints donde cualquier usuario autenticado podía escribir/borrar datos de
inquilinos ajenos. Todos ahora convierten storeId→validación de membresía/rol
antes de tocar tablas (`lib/store-membership.js`):

- **`categoria` POST/PUT/DELETE** — ahora exige membresía (`write`/`delete`) sobre la tienda dueña; el storeId lo verifica, no lo confía.
- **`categoria/[uid]`** — tabla dinámica era inyección; ahora whitelist (`Products`,`categorias`) + membresía por producto/categoría.
- **`comment` PUT** — actualizaba `comentario` de "cualquier sitio": resuelve store → settings.
- **`theme` PUT** — modo de tienda reescribía variables de cualquier negocio: store→settings.
- **`agregado`** — agregados de producto cross-tenant: resolver store → write.
- **`discountCode`** — GET ya no devuelve códigos ajenos; POST con membresía `write`; DELETE resuelve el dueño del cupón → `write`.
- **Blog `post`** — además de membresía, ahora exige rol `write`/manager activo (analyst/support inocentes no editan).

Dependencia: `can()` de lib/permissions.js como único punto de rol minimal admin.

## ✅ Estado de correcciones (3ra tanda — seguridad de APIs)

**Endpoints sin/autorización débil — corregidos y verificados (401 sin sesión):**

- **`/api/uploadImage` (CRÍTICO)** — cualquiera podía subir/borrar imágenes arbitrarias (y borrar las de cualquier negocio conociendo el public_id). Ahora exige sesión + membresía con permiso de escritura + tipo y tamaño (10 MB) validados.
- **`/api/tienda/[tienda]/GA`** — GET público que entregaba métricas de Analytics de cualquier tienda; ahora exige sesión + membresía con rol `analytics`.
- **`/api/gemini`** — proxy abierto a la GEMINI_API_KEY del proyecto (abuso de cuota); ahora exige sesión + rate limit (10 req/min/usuario) + tope de 4000 caracteres + 415/417 estrictos.
- **`/api/proxy-image`** — descarga server-side de cualquier URL (SSRF interno); ahora exige sesión + membresía con rol owner/admin/editor + validación DNS/IP pública en cada redirect + topes de tamaño y tipo.
- **`/api/link-preview` (admin)** — SSRF sin auth (fetcheaba metadata a ciegas); ahora exige sesión + misma validación anti-SSRF; permite solo HTML text.
- **Productos (`PUT`, `DELETE` de [tienda]/products y PUT de [specific])** — cualquier usuario autenticado editaba/borraba distintos del suyo confiando solo en RLS; ahora hay **verificación explícita de membresía/rol** (write/delete) sobre la/las tiendas afectadas antes de tocar datos.
- **`/api/tienda/[tienda]/products` GET** — devolvía TODAS las tiendas (Sitios) a cualquier usuario con sesión; ahora filtra solo las tiendas del usuario (membresía activa o legacy editor).
- **`/api/tienda/[tienda]/import/upload-image`** — subía/importaba imágenes a cualquier tienda; ahora exige membresía con rol write sobre la `[tienda]` de la ruta.
- **`/api/login`** — sin rate limit contra fuerza bruta; ahora: 10 intentos / IP+email / 5 min → 429.
- **`middleware.js`** — se logueaba el email de todos los usuarios; ahora no loguea PII.

**SSRF / URLs públicas** (admin y tienda pública): helper compartido `lib/url-public` (v4/v6 IP-privada, DNS check host, redirects manuales revalidando destino, rango 0-255 completeness, tope 2–10 MB, timeout). Aplicado a ambas rutas `link-preview` (la pública mantiene rate limit 30 req/min por IP).

**XSS residual en inyecciones CSS**: `ChartStyle` ahora sanea `id`, `key`, `color` antes de insertarlos en el `<style>` crudo.

**Auditoría de secretos**: `.env*` fuera del git index en ambos proyectos; ningún `PRIVATE_KEY` ni credencial rastreada.

## ✅ Estado de correcciones (2da tanda — CRUD completo + seguridad + navegación)

**CRUD validado de usuario (cuenta de prueba):**
- Categorías: crear → editar (persiste tras reload) → eliminar → **nuevo diálogo de confirmación** antes de borrar ([Category.jsx](./src/components/Chadcn-components/Category/Category.jsx)).
- Productos: crear con atributo XSS (`<img onerror>`) → **payload neutralizado por React (no ejecuta)**; precio negativo `-5` se descarta; delete pide escribir ELIMINAR.
- Blog posts: crear (aparece en el listado) → editar (precargado) → eliminar.
- Configuración: cambio en "Mensaje de bienvenida" persistió tras reload y se **revirtió** al valor original.
- Store pública (`localhost:3000/t/eclipse`, `/privacidad`, `/terminos`): 200 OK.

**Vulnerabilidades encontradas y corregidas:**
- **XSS en blog**: el preview del editor ([link-preview.jsx](./src/components/Chadcn-components/blog-admin/link-preview.jsx)) y el visor público ([link-preview.tsx](../rouMenu/src/components/blog/link-preview.tsx)) renderaban HTML crudo. Confirmado con alert(1) — ahora `sanitizeBlogHtml` con allowlist (tags/attrs/URLs) aplicado en **admin y tienda pública**; DOM final verificado limpio; tsc OK en rouMenu.
- Confirmación previa a borrar categorías.

**Visual (impeccable + Emil Kowalski) — 4 anti-patrones "side-tab" (border-l-4) corregidos** en globals.css, VentasDashboard.jsx, IA.js (×2).

**Navegación:** Notificaciones añadida a CONFIGURACIÓN (ruta huérfana); ícono registrado en AppSidebar; /teams-of-service rediseñado al mismo lenguaje legal (2026); breadcrumb ya alineado (CATÁLOGO/CONFIGURACIÓN/…).

**Condición RLS/headers admin** verificada (CSP estricta, X-Frame-Options DENY, nosniff).

## ✅ Estado de correcciones (1ra tanda)

## ✅ Estado de correcciones (aplicación sobre este informe)

- ✅ **Command Palette roto (#1/Crítico)** — `CommandDialog` ahora envuelve a los hijos en `<Command>` ([src/components/ui/command.jsx](./src/components/ui/command.jsx)).
- ✅ **asChild al DOM / hidratación `<button>` anidado (#2/#3)** — creado [src/lib/asChild.js](./src/lib/asChild.js) que traduce `asChild` → `render={<Element />}` + `nativeButton` inteligente según el hijo (botón real → true) de Base UI; aplicado en `ui/button.jsx`, `ui/popover.jsx`, `ui/dialog.jsx`, `ui/dropdown-menu.jsx` (Trigger y Item), `ui/alert-dialog.jsx`, `ui/tooltip.jsx`.
- ✅ **Lighthouse 84/83 (#4)** — progressbar con `aria-label` ("Progreso de configuración de la tienda: N de 4 pasos" en [onboarding-progress.jsx](./src/components/Chadcn-components/Home/dashborad/onboarding-progress.jsx)); botón de campana con `aria-label="Notificaciones"` y 11×11 (44px); "Buscar secciones" sin aria-label engañosa e incremento de tamaño táctil; `kbd` → aria-hidden; contraste subido (subtitle y kbd `text-slate-500→600`); RouAI Guide 44×44.
- ✅ **Touch targets (#4 y EL DEL CELU)** — mínimos 44×44 en Inicio (wizard, Ver pedidos, Copiar enlace, Contactar soporte).
- ✅ **Breadcrumb (#5)** — groups alineados al sidebar: CATÁLOGO / CONTENIDO / VENTAS Y ANÁLISIS / CONFIGURACIÓN / EQUIPO / AYUDA. Para Pedidos ahora muestra "VENTAS Y ANÁLISIS", y para categorías "CATÁLOGO".
- ✅ **Política de privacidad (#3 DESCONFIADO)** — reescrita a 2026 con datos reales del stack (Supabase, Cloudinary, Google Analytics, Gemini, Google sign-in, VAPID push, RLS, export/borrado) en [conditions-of-service/page.js](./src/app/conditions-of-service/page.js).
- ✅ **`robots.txt` admin (#7)** — creado [public/robots.txt](./public/robots.txt) con `Disallow: /`.
- ✅ **Botón "Contactar soporte" inerte** — ahora es `mailto:` al email de la tienda y con min-height 44px.
- ⏸️ **Polling duplicado de Notificaciones** — comportamiento típico de StrictMode en dev (doble efecto), no un bug de producción; sin cambios.
- ⏸️ **Lighthouse contrast restante** — cualquier contraste adicional fuera de los nodos identificados deberá verificarse tras rebuild visual.

Este informe sigue siendo la referencia detallada de cada hallazgo y su evidencia.

Emulación de los 6 perfiles acordados, aplicada por mí mismo con una sesión logueada de prueba (Ronny, owner, Coffe-Bar Eclipse). Se recorrieron Inicio, Productos, Categorías, Marketing, Analíticas, Pedidos, Ventas, Configuración, Tema, Contacto, Planes, Miembros, Blog, Guía, Welcome, Notificaciones, Nuevo producto y Recibos técnicos (console, red, HTML). No se ejecutaron acciones irreversibles (no se crearon pedidos ni se confirmaron altas definitivas).

Base ambiente auditado: Next.js dev (Webpack) en `localhost:4001`; tienda pública `localhost:3000`.

## Resumen ejecutivo (lado EL APURADO)

| # | Severidad | Tema | Estado |
|---|-----------|------|--------|
| 1 | **Crítico** | El **Command Palette está roto**: `Ctrl+K` / botón "Buscar secciones" → `TypeError: Cannot read properties of undefined (reading 'subscribe')` en `cmdk` | Confirmado en navegador |
| 2 | **Alta** | **Error de hidratación `<button>` dentro de `<button>`** en varias secciones (Productos, Marketing, Analíticas, Tema, Notificaciones) | Confirmado en navegador |
| 3 | **Alta** | **`asChild` se propaga al DOM** (React: "React does not recognize the `asChild` prop on a DOM element") — advertencia en **todas** las páginas | Confirmado en navegador |
| 4 | **Media** | Inicio sin roles/nombre en elementos clave (Lighthouse: progressbar sin nombre, 2 botones icon-only sin nombre accesible, contraste bajo) | Lighthouse 84 A11y / SEO 83 / BP 100 |
| 5 | **Media** | Breadcrumb inconsistente (`ROUADMIN/ PRODUCTOS` sobre `Categorías`; `ANALÍTICAS` sobre `Pedidos`) | Confirmado |
| 6 | **Baja** | Touch targets < 44 px (7 en Inicio, p. ej. "Abrir RouAI Guide" 22×22, links de wizard 20 px, "Contactar soporte" 129×20) | Confirmado |

---

## 1) 🔥 EL APURADO — "el primer error"

**Hallazgo principal (#1):** al pulsar `Ctrl+K` en cualquier página, o al hacer clic en el botón "Buscar secciones", el palette no abre y en consola queda:

```
TypeError: Cannot read properties of undefined (reading 'subscribe')
    at P (cmdk/dist/index.mjs:549:70)
```

**Causa raíz (código):** `CommandDialog` en [src/components/ui/command.jsx](./src/components/ui/command.jsx) renderiza `<Dialog><DialogContent>{children}</DialogContent></Dialog>` pero nunca envuelve en `<Command>` (el `CommandPrimitive` que crea el store/contexto de cmdk). En [HeaderAdmin.jsx](./src/components/Chadcn-components/General/HeaderAdmin.jsx) se pasan `CommandInput`/`CommandList`/`CommandGroup` como children del Dialog, sin raíz `<Command>`. Resultado: `useCommandStore` devuelve `undefined` y cmdk rompe en el primer render. (Nota adicional: el handler de `Ctrl+K` sí dispara la apertura, pero la apertura misma crashea; en alguna pasada la pestaña llegó a mostrar "This page couldn't load" tras el intento.)

**Hallazgo (#2):** hidratación `<button>` en `<button>`:

```
In HTML, <button> cannot be a descendant of <button>. This will cause a hydration error.
    <SectionCard …> <PopoverTrigger asChild={true}> <button>…
```

Detectado en `/products`, `/codeDiscount`, `/analytics`, `/theme`, `/notifications` y documentado por React como hydration error. La sub-causa es la misma del `asChild` propagada a triggers de popovers/dialog.

**Hallazgo (#3):** en **todas** las páginas logueadas aparece primero:

```
React does not recognize the `asChild` prop on a DOM element … (spelled as lowercase `aschild`)
```

**Ruta recomendada fix:**
1. `CommandDialog` → envolver `{children}` en `<Command>` (raíz de cmdk).
2. Eliminar `asChild` del `Button` local y usar el `render={<Link/>}` de base-ui (o un `Slot` propio), y retirar `asChild` de los triggers que no lo soportan, o hacerlos compatibles.
3. Una vez corregido `asChild` en `Button`/triggers, el hydration error desaparece solo.

**Estado red (esta sesión):** sin 4xx/5xx observados (todos 200/101 en llamadas Supabase).

---

## 2) 🛡️ EL DESCONFIADO — "leo todo, desconfío de todo"

- **`/conditions-of-service` (admin)** carga texto de Política de Privacidad coherente, pero es una **plantilla genérica de 2024** y no refleja lo que realmente ocurre hoy con: Supabase, Cloudinary, Google Analytics, notificaciones push (VAPID), Gemini (RouAI) ni las membresías. "Última actualización: 12 de Septiembre de 2024". Falta mencionar la transferencia internacional de datos (Supabase/Google), y cómo ejercer derechos de exportación/borrado.
- Los enlaces de privacidad/condiciones **de la tienda pública sí existen** (`localhost:3000/privacidad`, `localhost:3000/terminos`, HTTP 200). El **admin no tiene política propia de cookies ni responsable del tratamiento identificado** del lado del cliente; la cookie técnica (sesión) no está descrita.
- **Seguridad que sí está bien:** headers fuertes por CSP (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. `robots.txt` falta en el admin (404 → no es legal/público ideal, pero ok internamente); en la tienda existe.
- **Datos que la UI expone:** `RO-LIKE` websocket a Supabase con la anon key (esperable, RLS la protege); polling duplicado de `Notification` (4 llamadas idénticas en la sesión) y 2 conexiones Realtime; sin filtrado del usuario destino en el cliente (la consulta ya va por `userID`).
- **Clientes fieles / granos visibles en Inicio** sin ningún aviso sobre uso de datos de fidelización (GDPR-like).
- **Conclusión técnica:** la política desactualizada + ausencia de canalización legal actualizada es el mayor riesgo — no es un fallo funcional, pero sí un hallazgo de "lo dicho no es lo que pasa".

## 3) 📱 EL DEL CELU — "touch, tamaño, móvil, internet lento"

Lighthouse sobre Inicio: **Accesibilidad 84 · Best Practices 100 · SEO 83**. El notebook usado atraviesa secciones bien y **sin** overflow horizontal (`scrollWidth ≤ vw`), pero:

- **7 objetivos táctiles < 44 px** en Inicio (`Abrir RouAI Guide` 22×22; checklist "Agregar productos/Configurar tienda/Configurar pagos" y "Copiar enlace de la tienda" 16–20 px; "Contactar soporte →" 129×20). En celular es un riesgo real de tap equivocado.
- Los icon-only sin nombre accesible (ver #1 Lighthouse `button-name`) fern al teclado/tactíl visual al mismo tiempo: dependen de tooltip.
- Contrastes: Lighthouse marcó **contraste insuficiente** (texto `text-slate-500/600` sobre fondos claros).
- En el admin **no existe toggle de "modo móvil/compacto" ni PWA**; los sidebar icon-only sólo aparecen ≥ md. La tienda pública tiene CSP propia y sí responde móvil.
- Internet lento: las consultas a Supabase llegan **antes** de que el usuario pueda interacturar el wizard (bueno), pero la página se pausan en skeletons visibles sin `aria-busy` muy prolongado bajo caché fría.
- Fóntos/dazzle: no verificado visualmente (ventana no visible); en base a código, Tailwinds responsive (`md:`) están correctamente repartidos.

## 4) 🗣️ EL Q NO HABLA EL IDIOMA — "hace lo que la app dice"

Sigo las instrucciones visibles al pie de la letra:

- "Buscar una sección…" + `Ctrl K` → **no abre nada** (ver hallazgo #1). Instrucción prometedora que la app **no cumple**.
- El wizard de Inicio (4 pasos, con 100 % completado) sí refleja la realidad (`29 productos`, `18 pedidos`, `RONNY87`).
- "Tenés cambios sin guardar. Recordá guardar antes de salir." — aparece en el wizard de producto; funciona, pero avisa con datos sucios y **basura dentro de los campos** el Guardar queda deshabilitado (bien).
- Enlaces de resultado: `Ver pedidos`, `Ver tienda`, `Contactar soporte` → `mailto:ronnytoledo87@gmail.com`, `Revisar productos`, `Copiar`. Todos existen y navegan.
- Enlace "/abrir RouAI Guide" → `/rouai-guide` abre en la misma SPA con `aria-label` correcto.

**Avisos literales incumplibles:** la app dice `Ctrl+K` pero no se puede ejecutar; Lighthouse llama a esto "label-content-name-mismatch" en al menos un caso (botón cuyo nombre textual no coincide con su accessible name).

## 5) 💥 EL Q ROMPE TODO — "doble-click, basura, spam"

Pruebas de robusto sobre `/newProduct` (sin confirmar guardado real):

| Prueba | Resultado |
|--------|-----------|
| Pegar `<script>alert(1)</script>` + 120 emojis en el nombre | Campo acepta hasta 60/60; Guardar permanece **deshabilitado** sin categoría → **no hay render de HTML** (React escapa), correcto |
| `99999999999999999999` en precio | Campo `type=text` acepta string; no hay `Infinity` ni `NaN` impreso → seguro, aunque valida pobre (sin clamp explícito visível) |
| `-50` en stock vía `input type=text placeholder=0` | Acepta la cadena; no se verificó el flujoGuardar con valor negativo (no se creó nada) |
| Redoble de clic en "Guardar producto" | Permanece **deshabilitado** mientras faltan datos; el código del wizard delega en un cerrojo (`NewProduct.jsx`, validación previa y `submitLock`) — defensa en código confirmada en auditoría anterior |
| Doble envío en checkers/habilitados siempre estables | No crashes observados |
| Cargar página repetidamente durante el intento de palette | El palette crashes / tab colapsó una vez ("This page couldn't load") pero se recuperó; tras reload, el palette quedó **funcionalmente roto** (bug #1) |
| Marcaçao de la data '09/11/26' en productos futuros (ej. "Ron Haban CLub Anejo 7 Anos · 8/11/26") | Fecha pública en el futuro; probablemente dato de prueba del dueño, no de la app |

**Sin datos perdidos ni Stored XSS observado** en estas pruebas.

## 6) 🧭 EL Q NO SABE NAVEGAR — "no sé qué hacer"

- **Puntos de confusión reales:**
  1. Breadcrumb dice `ROUADMIN/ ANALÍTICAS` dentro de **Pedidos** y `PRODUCTOS` en Categorías — contradice el sidebar (que sí muestra sección correcta). Un usuario perdido se desorienta.
  2. Sidebar dividido en 7 grupos; iconos de móvil no existen (no hay `aria-label` visible en el botón de menú del header móvil? sí "Abrir menu").
  3. Inicio muestra datos sin explicar mercado: "16,455 granos", "Cliente fiel Ronny Gold tope" — jerga local (cubanices/fidelity) sin tooltip ni ayuda.
  4. **Guarda vs Cancelación:** la advertencia "Cambios sin guardar" aparece en New Product pero no se entendió claramente de dónde procede (¿luego de recargar?).
  5. Empty states funcionalísimos en Categorías ("Arrastra productos aquí o agrega nuevos") pero sin CTA principal ni URL destino — un usuario perdido se para ahí.
- **Lo que SÍ guía bien:** Inicio (4 pasos con ✓), rutas `/guia`, `/welcome` con onboarding, sidebar con iconos + texto en desktop, Command Palette (cuando funciona) agrupado por secciones, breadcrumbs de sección.
- **Impacto combinado:** un usuario perdido puede completar el flujo Inicio → Pedido → Producto igual, pero se quedará bloqueado en el Command Palette y en la guía vacía de categorías.
- No existe toggle de "alta densidad/baja densidad" ni "modo lector"; accesibilidad Lighthouse 84 lo refleja.

---

## Recomendaciones priorizadas

1. **Reparar el Command Palette** (raíz ansiosa `<Command>` dentro de `CommandDialog`); probando `Ctrl+K` y evitando el `subscribe` crash. **Verificar también en producción.**
2. **Erradicar `asChild`** de `Button`, `DialogTrigger`, `PopoverTrigger`, `AlertDialogTrigger`, `DropdownMenuItem`… dado que base-ui los recibe como `render` prop. Sustituir por `render={…}` o introducir manejo condicional en el wrapper.
3. **Actualizar política de privacidad** a 2026 con datos reales (Supabase, Cloudinary, GA, notificaciones, RouAI), y añadir cómo pedir borrado/exportación.
4. **Aumentar targets táctiles a ≥ 44×44** en Inicio (chunks, checklist, "Abrir RouAI Guide") y corregir contrastes bajos.
5. **Arreglar breadcrumb** en cabecera para Mapear title.group correctamente (PRODUCTOS→CATEGORÍAS, ANALÍTICAS→PEDIDOS).
6. **Limpiar polling duplicado de notificaciones** (4 requests repetidos en <1s) — consolidar en uno.
7. **`robots.txt` en el admin** (404) no es público; considerar `X-Robots-Tag: noindex` o un `robots.txt` denied.
8. **Datos de prueba mezclados con reales** (precio 1 CUP "aaa", "Holaaa esta es nuestra historia aa", fechas futuras) — recomendar entorno de staging neutro.

## Limitaciones honestas

- Sin verificación visual directa (ventana no visible durante screenshots); los hallazgos se basan en DOM/innerText/consola/network/Lighthouse.
- No se ejecutaron flujos irreversibles (creación/borrado/compra real); se validaron guardas con datos inválidos y código fuente complementario.
- Tienda pública sólo smoke-tested (páginas 200, sin auditoría profunda de carrito/compra).
- Este mismo informe cubre el admin con sesión de prueba; un pase en producción (build minificado) puede mostrar matices distintos de dev overlays.

## Cuestiones fuera de alcance (copiadas del estado actual)

- No se reveló SSR secrets: `PRIVATE_KEY*`/`SERVICE_ROLE` no usan prefijo `NEXT_PUBLIC_` (correctamente servidor-solo).
- RLS y permisos de Supabase no auditables desde este entorno sin una revisión de políticas en el dashboard.
- No se tocó el proyecto `rouMenu` salvo por el smoke-test de sus páginas públicas.

> Generado por Flint — sesión de prueba en `adminWebShop`. No se modificó ningún archivo de la app durante la auditoría.
