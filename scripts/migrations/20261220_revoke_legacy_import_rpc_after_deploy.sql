begin;

revoke all on function public.import_catalog_products(uuid, jsonb)
  from public, anon, authenticated;

commit;
