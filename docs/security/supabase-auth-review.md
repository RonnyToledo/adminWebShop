# Revisión de autenticación y seguridad de Supabase

**Fecha de revisión:** 2026-12-18  
**Proyecto:** `lwuooleghpdcgnmgubdt`  
**Tipo de revisión:** auditoría y hardening puntual. No se modificaron tablas base ni datos de negocio; se restringieron permisos de ejecución y lectura de vistas mediante migraciones específicas.

## Resumen ejecutivo

Los asesores de Supabase reportaron:

- 33 funciones `SECURITY DEFINER` ejecutables por `anon`.
- 64 funciones `SECURITY DEFINER` ejecutables por `authenticated`.
- 6 vistas con comportamiento `SECURITY DEFINER`.
- 16 funciones con `search_path` no fijado.
- Protección contra contraseñas comprometidas desactivada.
- Actualización de PostgreSQL pendiente.

Estos conteos no implican que cada objeto sea explotable. Hay funciones públicas legítimas —por ejemplo, validadores usados por RLS, consultas de estado y el RPC público de creación de pedidos— que necesitan una revisión individual.

## Hallazgos prioritarios

### P0 — Funciones de mantenimiento ejecutables por usuarios públicos

Se verificó que las siguientes funciones tienen permisos de ejecución para `PUBLIC`, `anon`, `authenticated` y `service_role`:

- `public.delete_old_invisible_products()`
- `public.delete_expired_codes()`
- `public.deactivate_expired_sites()`
- `public.sync_sales_daily(date)`

Las cuatro están invocadas por trabajos de `pg_cron` que se ejecutan como `postgres`:

| Trabajo | Programación | Función |
|---|---|---|
| 4 | 03:00 diario | `delete_old_invisible_products()` |
| 34 | 00:00 diario | `delete_expired_codes()` |
| 38 | 00:00 diario | `deactivate_expired_sites()` |
| 43 | 03:05 diario | `sync_sales_daily(current_date)` |

**Riesgo:** un cliente anónimo o autenticado puede invocar directamente tareas destinadas a mantenimiento interno. En particular, hay funciones que eliminan productos o códigos y otra que desactiva tiendas.

**Corrección propuesta, NO aplicada:**

```sql
BEGIN;

REVOKE EXECUTE ON FUNCTION public.delete_old_invisible_products()
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.delete_expired_codes()
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.deactivate_expired_sites()
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.sync_sales_daily(date)
  FROM PUBLIC, anon, authenticated;

COMMIT;
```

Los trabajos programados se ejecutan como propietario `postgres`, y las funciones conservan una concesión explícita a `service_role`. La revocación propuesta no elimina el permiso del propietario ni el de `service_role`. Antes de aplicarla debe comprobarse una última vez que ningún consumidor legítimo usa esas funciones con la clave pública.

### P0 — RPC de visitas con capacidad de alterar métricas

`public.update_visits_manual(text, integer, jsonb)` es `SECURITY DEFINER` y acepta ejecución de `anon` y `authenticated`. Su cuerpo permite establecer las visitas de una tienda y las visitas de sus productos sin comprobar identidad ni rol.

No se encontró una llamada en los repositorios examinados de RouAdmin, RouMenu o Master. Aun así, debe verificarse que no exista un consumidor externo antes de revocar su ejecución pública.

### P1 — RPC de mantenimiento sobre pedidos

`public.check_and_reset_visto_older_than_6_months()` puede actualizar `orders.is_seen` para pedidos antiguos vinculados al campo legado `legacy_event_id`, sin validar identidad. No se encontró un consumidor en los repositorios examinados ni un trabajo de cron asociado.

Debe verificarse si el mecanismo legado sigue vigente y, si no, restringir su ejecución a un rol interno.

### P1 — Identidad de comprador en creación pública de pedidos

`public.create_order_event(..., p_user uuid)` es un RPC público necesario para recibir pedidos desde el catálogo. Sin embargo, el wrapper no comprueba que un `p_user` suministrado por el cliente coincida con `auth.uid()`.

**Corrección propuesta:** permitir `p_user IS NULL` para pedidos de invitados y exigir `p_user = auth.uid()` cuando venga informado. El RPC interno `create_order_event_unrestricted` no es ejecutable por `anon` ni por `authenticated`, lo cual debe conservarse.

### P1 — Vista pública que expone perfiles completos

`public.public_profiles` tiene lectura para `anon` y `authenticated` y su definición devuelve `id`, `name` e `image` de todas las filas de `public."user"`, sin filtro.

RouMenu utiliza esta vista para resolver nombres e imágenes de autores de opiniones, pasando una lista de IDs conocidos. Ese filtro del cliente no impide que un consumidor externo consulte la vista directamente y enumere todos los perfiles.

Se verificó que RouMenu consulta `public_profiles` desde el catálogo y los feeds de opiniones para autores de comentarios y respuestas. La vista `public_user_profiles` tiene el mismo contrato (`id,name,image`) y, en la base actual, cubre los 37 autores de opiniones/respuestas públicas identificados. Para no depender de que un autor de respuesta también haya escrito una opinión, la migración `scripts/migrations/20261218_public_profiles_security.sql` filtra `public_profiles` por autores de comentarios y respuestas vinculados a tiendas/productos públicos. La salida observada pasó de 314 perfiles a 37, sin dejar fuera autores actuales.

**Hallazgo adicional:** ambas vistas eran automáticamente actualizables y concedían `INSERT`, `UPDATE` y `DELETE` (además de otros privilegios) a `anon` y `authenticated`. Como el propietario de las vistas es `postgres` y las vistas usan el contexto de su propietario, esos permisos podían permitir escrituras que el cliente no necesita. La migración revoca todos los privilegios de cliente y vuelve a conceder únicamente `SELECT` en ambas vistas. Se conserva `security_barrier=true`; no se cambia a `security_invoker` porque `anon` no tiene lectura directa de `public."user"` y se rompería el contrato público.

### P1 — Vistas SECURITY DEFINER

Se identificaron seis vistas con ejecución bajo privilegios del propietario:

- `public_platform_reviews`
- `public_pricing_settings`
- `public_profiles`
- `public_store_traffic_daily`
- `public_stores`
- `public_user_profiles`

Algunas tienen filtros públicos intencionales (tiendas activas, opiniones publicadas o autores de opiniones). Otras exponen datos agregados o perfiles. No se debe cambiar todas a `security_invoker=true` en bloque: primero hay que verificar RLS y los permisos de las tablas base, porque podrían desaparecer datos públicos legítimos o romper RouMenu.

### P2 — RLS sin políticas

Las tablas `cart_push_reminders`, `ga_sync_requests` y `owner_renewal_reminders` tienen RLS habilitado y no tienen políticas. Esto bloquea el acceso ordinario de `anon` y `authenticated`; puede ser correcto si son tablas exclusivamente de backend/service role. Falta verificar sus consumidores y grants para documentar esa decisión.

### P2 — Configuración de Auth y plataforma

- Activar la protección contra contraseñas filtradas en la configuración de Auth.
- Planificar la actualización de PostgreSQL después de revisar el aviso del proyecto y el mantenimiento disponible.
- Revisar las 16 funciones con `search_path` no fijado. En funciones privilegiadas, fijar un camino seguro y calificar explícitamente los objetos.
- Revisar los grants `EXECUTE` de las 33 funciones públicas y de las 64 funciones disponibles a usuarios autenticados, separando endpoints públicos intencionales de operaciones internas.

## Cambios de aplicación realizados en esta rama

- El proxy de Next.js usa `auth.getClaims()` para renovar/validar el JWT en el ciclo SSR; las comprobaciones de identidad de servidor siguen usando `auth.getUser()`.
- Los Route Handlers reutilizan la fábrica de cliente de servidor con cookies de la petición.
- El selector de cuentas deja de persistir access/refresh tokens en `localStorage`; solo guarda identidad básica y exige volver a introducir credenciales al cambiar de cuenta.
- La respuesta de login deja de enviar la sesión/tokens en JSON.
- El limitador local de login está acotado en memoria y se considera best-effort, no una defensa distribuida. Los límites de Supabase Auth deben seguir configurados.

## Estado

**Cambios aplicados y verificados en producción:**

- Se revocó `EXECUTE` a `PUBLIC`, `anon` y `authenticated` en las cuatro funciones de mantenimiento; los cuatro cron jobs siguen ejecutándose como `postgres`.
- Se aplicó `scripts/migrations/20261218_public_profiles_security.sql`: `public_profiles` solo expone autores de comentarios/respuestas de tiendas y productos públicos; ambas vistas quedan con permiso de lectura para clientes y sin permisos de escritura.

Las demás funciones y vistas identificadas permanecen pendientes de análisis individual. No se modificaron `update_visits_manual`, `check_and_reset_visto_older_than_6_months` ni `create_order_event`.
