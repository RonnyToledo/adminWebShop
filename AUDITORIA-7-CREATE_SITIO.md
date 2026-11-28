# Auditoría 7 — Cierre del flujo `create_sitio` (2026-11-15)

Tienda de prueba creada **con éxito** en producción el 2026-11-15T18:04 aprox. (RPC `create_sitio` de producción, versión del cliente).

## Datos de la tienda creada (Lucía Prueba)
- UUID `51df1741-3a62-4185-b559-0e2bfef3963d`, `sitioweb = caf_prueba_noviembre`, región `06` (Cienfuegos), municipio Cienfuegos, plan `trial`, vence 2026-11-22, email lucia.prueba.nov@example.com, cell +53 524 891 05, Editor = 743344dd-d4c4-43fb-8460-476cadd51086.

## Bugs del flujo /welcome → crear tienda → dashboard (y fixes aplicados)

### 1) LIVE `regions` solo tenía 4 provincias CU
El wizard lee `public/state.json` (dataset estático, 16 provincias CU) pero `create_sitio` valida `_region` contra `public.regions` (producción: `05 Villa Clara`, `06 Cienfuegos`, `08 Ciego de Avila`, `09 Camagüey` únicamente). Cualquier otra provincia → `400 {"message":"La región indicada no existe o está inactiva"}` DESPUÉS de rellenar todo el wizard.
- Fix inmediato: usar Cienfuegos (única elección libre junto con las otras 3).
- Fix propuesto: `scripts/migrations/20261115_seed_regions_cu.sql` (siembra las 12 faltantes, `ON CONFLICT DO NOTHING`).
- Recomendación estructural: el dataset estático debe dejar de mandar sobre `regions` (o filtrar el dropdown por las activas en DB) — actualmente cualquier país ≠ CU colapsaría igual al enviar.

### 2) Bucle /welcome para owners no promocionados
La función desplegada en producción NO eleva `public.user.role` ni crea `store_members` (confirmado: `store_members` vacío para Lucía; `Sitios.Editor` sí = ella). El layout, `/welcome` y `useContext` condicionaban "onboarding completo" a `role !== 'user'`, así que:
- `/` → 307 → `/welcome` (bucle),
- `/welcome` → mostraba PASO 1 de nuevo a pesar de poseer tienda.

Fix (sin tocar BD):
- `src/lib/permissions.js`: helper `hasElevatedStoreRole` (owner/admin/manager).
- `src/app/welcome/page.js`: redirect a `/` si hay rol global elevado O rol de tienda con control.
- `src/app/layout.js`: idem para el 307 global.
- `src/context/useContext.js`: `needsOnboarding` alineado (mismas 2 condiciones).

### 3) ga-utils asumía sitioweb = UUID
`fetchGAData(tienda)` pasaba el slug (`caf_prueba_noviembre`) a `blogs.ui_store` (uuid) → `invalid input syntax for type uuid` en cada render del dashboard (error tragado → analítica de blogs en blanco).
Fix: `getStoreBlogIds` resuelve slug → UUID vía `Sitios.sitioweb` antes de consultar blogs. Sigilo en consola = analítica de blog funcionando.

### 4) 502 en XHR frente a fetch OK desde el mismo origen
`POST /api/tienda/` vía axios XHR devolvía 502 con duración ~68 ms, mientras que un `fetch` directo (mismo origen, mismo FormData) alcanzaba al servidor (201/400). No reproducido de forma consistente post-cambio; observar. Si persiste, la capa entre dev-server y proxy del navegador in-app está respondiendo por el dev-server antes de tiempo (possible stale connection upstream of `next dev`). La 308 (`POST /api/tienda/` → `/api/tienda`) existe pero fue seguida por axios.
Nota: `npm notice` + overlays de Next en dev pueden confundir el análisis; verificar también contra `next build && next start` en el puerto 4001.

### 5) El RPC de producción no escribe `store_members` ni promueve
Consecuencia: panel admin no refleja owner hasta backfill manual. Ver `scripts/migrations/20261115_backfill_lucia_store_membership.sql` (opcional; el fix de la app tolera el estado actual).

## Opcional / pendiente
- Confirmar visualmente (tras reload) que Lucía entra a `/` con dashboard 0 productos y sidebar nuevo.
- Ejecutar las 2 migraciones en SQL Editor (seed regions + backfill) si se quiere el estado canónico.
- Rotar `SUPABASE_SERVICE_ROLE_KEY` de producción si alguna vez estuvo expuesta (pre-existe `.env.local` placeholder).
- `/impeccable critique` del flujo de onboarding (primer uso vs. usuario con tienda) — sin ejecutar (sin navegador en este tramo).
- Seed de productos de muestra SOLO en entorno de prueba si se desea validar analítica GA; no en producción.
