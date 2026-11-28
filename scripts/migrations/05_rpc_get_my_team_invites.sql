-- 05_rpc_get_my_team_invites.sql | Run FIFTH.
DROP FUNCTION IF EXISTS public.get_my_team_invites();
CREATE FUNCTION public.get_my_team_invites()
RETURNS TABLE(
  id bigint,
  store_id uuid,
  store_name text,
  email text,
  role text,
  status text,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT ti.id, ti.store_id, s.name, ti.email, ti.role, ti.status, ti.created_at
  FROM public.team_invites ti
  LEFT JOIN public."Sitios" s ON s."UUID" = ti.store_id
  WHERE lower(ti.email) = lower((select email from public."user" where id = auth.uid()))
    AND ti.status = 'pending';
$$;
REVOKE ALL ON FUNCTION public.get_my_team_invites() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_team_invites() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_my_team_invites() TO authenticated;
