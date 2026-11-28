-- 07_rpc_decline_team_invite.sql | Run SEVENTH.
DROP FUNCTION IF EXISTS public.decline_team_invite(bigint);
CREATE FUNCTION public.decline_team_invite(p_invite_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_email text;
  v_rows  integer;
BEGIN
  SELECT email INTO v_email FROM public."user" WHERE id = auth.uid();
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Usuario no autenticado';
  END IF;
  UPDATE public.team_invites
  SET status = 'rejected', responded_at = now()
  WHERE id = p_invite_id
    AND lower(email) = lower(v_email)
    AND status = 'pending';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RAISE EXCEPTION 'Invitacion invalida o ya procesada';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.decline_team_invite(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.decline_team_invite(bigint) FROM anon;
GRANT EXECUTE ON FUNCTION public.decline_team_invite(bigint) TO authenticated;
