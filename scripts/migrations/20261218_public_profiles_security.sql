-- Restringe los perfiles públicos a autores de opiniones/respuestas
-- asociadas a tiendas o productos públicos y elimina permisos de escritura
-- innecesarios sobre ambas vistas.
--
-- La vista conserva SECURITY DEFINER porque anon no tiene SELECT directo
-- sobre public."user". El filtro limita explícitamente los perfiles expuestos.
-- Las vistas siguen siendo de solo lectura para anon/authenticated.

BEGIN;

CREATE OR REPLACE VIEW public.public_profiles
WITH (security_barrier = true)
AS
SELECT account.id, account.name, account.image
FROM public."user" AS account
WHERE
  EXISTS (
    SELECT 1
    FROM public.store_comments AS sc
    WHERE sc.user_id = account.id
      AND public.is_public_store(sc.store_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.product_comments AS pc
    WHERE pc.user_id = account.id
      AND public.is_public_product(pc.product_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.replies AS r
    JOIN public.store_comments AS sc
      ON sc.id = r.id_comment
    WHERE r.user_id = account.id
      AND public.is_public_store(sc.store_id)
  )
  OR EXISTS (
    SELECT 1
    FROM public.replies_coment AS r
    JOIN public.product_comments AS pc
      ON pc.id = r.id_comment
    WHERE r.user_id = account.id
      AND public.is_public_product(pc.product_id)
  );

-- Estas vistas son automáticamente actualizables por su definición simple.
-- Los clientes solo necesitan leer id/name/image; no deben modificar perfiles
-- ni usar las vistas como vía de escritura privilegiada.
REVOKE ALL PRIVILEGES ON TABLE public.public_profiles
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.public_profiles TO anon, authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.public_user_profiles
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.public_user_profiles TO anon, authenticated;

COMMIT;
