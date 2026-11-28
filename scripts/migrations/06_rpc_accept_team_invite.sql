-- 06_rpc_accept_team_invite.sql | Run SIXTH.
DROP FUNCTION IF EXISTS public.accept_team_invite(bigint);
CREATE FUNCTION public.accept_team_invite(p_invite_id bigint)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_email  text;
  v_invite public.team_invites%ROWTYPE;
BEGIN
  SELECT email INTO v_email FROM public."user" WHERE id = auth.uid();
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Usuario no autenticado';
  END IF;
  SELECT * INTO v_invite
  FROM public.team_invites
  WHERE id = p_invite_id
    AND lower(email) = lower(v_email)
    AND status = 'pending'
  FOR UPDATE
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitacion invalida o ya procesada';
  END IF;
  INSERT INTO public.store_members (store_id, user_id, store_role, invited_by, active)
  VALUES (v_invite.store_id, auth.uid(), v_invite.role, v_invite.invited_by, true)
  ON CONFLICT (store_id, user_id)
  DO UPDATE SET store_role = EXCLUDED.store_role,
                invited_by = EXCLUDED.invited_by,
                active     = true;
  UPDATE public."user" SET role = 'manager'
  WHERE id = auth.uid() AND role = 'user';
  UPDATE public.team_invites
  SET status = 'accepted', responded_at = now()
  WHERE id = v_invite.id;
  RETURN v_invite.store_id;
END;
$$;
REVOKE ALL ON FUNCTION public.accept_team_invite(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.accept_team_invite(bigint) FROM anon;
GRANT EXECUTE ON FUNCTION public.accept_team_invite(bigint) TO authenticated;
