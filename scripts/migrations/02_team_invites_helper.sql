-- 02_helper.sql | Admin check used by policies. Run SECOND.
CREATE OR REPLACE FUNCTION public._team_invite_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."user" u
    WHERE u.id = auth.uid()
      AND u.role = 'admin'
  );
$$;
REVOKE ALL ON FUNCTION public._team_invite_is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public._team_invite_is_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public._team_invite_is_admin() TO authenticated;
