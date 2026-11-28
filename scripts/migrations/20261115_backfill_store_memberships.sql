-- Opcional (post-creación de tienda): registrar la membresía canónica
-- --------------------------------------------------------------------------
-- La función create_sitio desplegada en producción NO crea la fila
-- store_members (versión acordada con el cliente). La app ya tolera ese
-- estado (fallback legado Sitios.Editor → store_role='owner'), pero
-- conviene registrar la membresía canónica.
--
-- Datos:
--   Lucía Prueba  UUID 51df1741-3a62-4185-b559-0e2bfef3963d
--   Pedro Prueba  UUID a0c21da9-1d11-4c92-99da-1ef9b847a943
--   Ramón Prueba  UUID afb72749-184d-4893-8657-55ae0985314b
--     (Ramón ya tiene su membresía creada por RPC; el ON CONFLICT la deja intacta)
--
-- NOTA DE MODELO: NO se auto-promueve public.user.role. La elevación de rol
-- (p. ej. a 'manager') la controla el flujo admin de :3000, no la creación
-- de tienda. Si igualmente decides promoverlos, descomenta el bloque inferior
-- bajo tu propia decisión.

BEGIN;

INSERT INTO public.store_members (store_id, user_id, store_role, invited_by)
VALUES
  ('51df1741-3a62-4185-b559-0e2bfef3963d',
   '743344dd-d4c4-43fb-8460-476cadd51086', 'owner',
   '743344dd-d4c4-43fb-8460-476cadd51086'),
  ('a0c21da9-1d11-4c92-99da-1ef9b847a943',
   '101fba3b-18eb-44a6-aa5d-9a0e50921a06', 'owner',
   '101fba3b-18eb-44a6-aa5d-9a0e50921a06'),
  ('afb72749-184d-4893-8657-55ae0985314b',
   '1b0a9d26-63cf-487a-990b-4125b8931065', 'owner',
   '1b0a9d26-63cf-487a-990b-4125b8931065')
ON CONFLICT (store_id, user_id) DO NOTHING;

-- Opcional bajo TU criterio explícito (no automático):
-- UPDATE public."user" SET role = 'manager'
--  WHERE id IN ('743344dd-d4c4-43fb-8460-476cadd51086',
--               '101fba3b-18eb-44a6-aa5d-9a0e50921a06')
--    AND role = 'user';

COMMIT;

-- Verificación:
-- SELECT sm.store_role, sm.store_id, sm.user_id FROM public.store_members sm
--  WHERE sm.user_id IN ('743344dd-d4c4-43fb-8460-476cadd51086','101fba3b-18eb-44a6-aa5d-9a0e50921a06');
