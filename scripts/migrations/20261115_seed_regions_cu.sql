-- Migración: sembrar provincias CU faltantes en public.regions
-- ---------------------------------------------------------------
-- Problema detectado (auditoría 2026-11-15):
--   El wizard de creación de tienda ofrece las 16 provincias cubanas
--   (fuente: public/state.json, dataset estático), pero la tabla
--   public.regions en producción solo contiene 4 filas para CU:
--     05 Villa Clara, 06 Cienfuegos, 08 Ciego de Avila, 09 Camagüey
--   La función create_sitio valida `_region` contra regions.region_code
--   y rechaza con "La región indicada no existe o está inactiva".
--
--   Resultado: cualquier provincia fuera de las 4 cargadas frena el alta
--   de la tienda DESPUÉS de rellenar todo el wizard.
--
-- Fix: sembrar las provincias CU faltantes con active = true.
-- Idempotente: INSERT ... ON CONFLICT (region_code) DO NOTHING.
-- No afecta países distintos de CU.

BEGIN;

INSERT INTO public.regions (country_code, region_code, name, active)
VALUES
  ('CU', '01', 'Pinar del Río', true),
  ('CU', '03', 'Havana', true),
  ('CU', '04', 'Matanzas', true),
  ('CU', '07', 'Sancti Spíritus', true),
  ('CU', '10', 'Las Tunas', true),
  ('CU', '11', 'Holguín', true),
  ('CU', '12', 'Granma', true),
  ('CU', '13', 'Santiago de Cuba', true),
  ('CU', '14', 'Guantánamo', true),
  ('CU', '15', 'Artemisa', true),
  ('CU', '16', 'Mayabeque', true),
  ('CU', '99', 'Isla de la Juventud', true)
ON CONFLICT (region_code) DO NOTHING;

COMMIT;

-- Verificación:
-- SELECT country_code, region_code, name FROM public.regions
--  WHERE country_code = 'CU' ORDER BY region_code;
