-- Opcional (post-creación de tienda): alinear public.user con la propiedad.
-- --------------------------------------------------------------------------
-- Contexto: la función create_sitio desplegada en producción NO eleva
-- public.user.role ni crea la fila store_members (versión acordada con el
-- cliente). La app ya tolera ese estado (fallback legado Sitios.Editor →
-- store_role='owner'), pero conviene llevarlo a la forma canónica para que
-- el panel de super-admin y los joins store_members muestren lo correcto.
--
-- Datos de la tienda de prueba creada el 2026-11-15 (Lucia Prueba):
--   Sitios.UUID = 51df1741-3a62-4185-b559-0e2bfef3963d
--   sitioweb     = caf_prueba_noviembre
--   Editor       = 743344dd-d4c4-43fb-8460-476cadd51086 (lucia.prueba.nov@example.com)
--
-- Si prefieres NO tocar el rol global, ejecuta solo el INSERT.

BEGIN;

-- 1) Elevar el rol global user → manager (mismo criterio que la variante de
--    migración scripts/migrations/20261112_fix_create_sitio_rpc.sql)
UPDATE public."user"
   SET role = 'manager'
 WHERE id = '743344dd-d4c4-43fb-8460-476cadd51086'
   AND role = 'user';

-- 2) Crear la membresía canónica store_members(owner)
INSERT INTO public.store_members (store_id, user_id, store_role, invited_by)
VALUES (
  '51df1741-3a62-4185-b559-0e2bfef3963d',
  '743344dd-d4c4-43fb-8460-476cadd51086',
  'owner',
  '743344dd-d4c4-43fb-8460-476cadd51086'
)
ON CONFLICT (store_id, user_id) DO NOTHING;

COMMIT;

-- Verificación:
-- SELECT u.role FROM public."user" u WHERE u.id = '743344dd-d4c4-43fb-8460-476cadd51086';
-- SELECT sm.store_role FROM public.store_members sm WHERE sm.user_id = '743344dd-d4c4-43fb-8460-476cadd51086';
