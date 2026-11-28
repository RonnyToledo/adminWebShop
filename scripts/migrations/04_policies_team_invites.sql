-- 04_policies_team_invites.sql | Run FOURTH.
DROP POLICY IF EXISTS "Store managers read team invitations" ON public.team_invites;
DROP POLICY IF EXISTS "Store managers create team invitations" ON public.team_invites;
DROP POLICY IF EXISTS "Store managers update team invitations" ON public.team_invites;
DROP POLICY IF EXISTS "Store managers remove team invitations" ON public.team_invites;
CREATE POLICY "Store managers read team invitations"
  ON public.team_invites
  FOR SELECT
  TO authenticated
  USING (
    public._team_invite_is_admin()
    OR EXISTS (
      SELECT 1 FROM public.store_members sm
      WHERE sm.store_id = team_invites.store_id
        AND sm.user_id = (select auth.uid())
        AND sm.active
        AND sm.store_role IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public."Sitios" s
      WHERE s."UUID" = team_invites.store_id
        AND s."Editor" = (select auth.uid())
    )
  );
CREATE POLICY "Store managers create team invitations"
  ON public.team_invites
  FOR INSERT
  TO authenticated
  WITH CHECK (
    invited_by = (select auth.uid())
    AND status = 'pending'
    AND (
      public._team_invite_is_admin()
      OR EXISTS (
        SELECT 1 FROM public.store_members sm
        WHERE sm.store_id = team_invites.store_id
          AND sm.user_id = (select auth.uid())
          AND sm.active
          AND sm.store_role IN ('owner', 'admin')
      )
      OR EXISTS (
        SELECT 1 FROM public."Sitios" s
        WHERE s."UUID" = team_invites.store_id
          AND s."Editor" = (select auth.uid())
      )
    )
  );
CREATE POLICY "Store managers update team invitations"
  ON public.team_invites
  FOR UPDATE
  TO authenticated
  USING (
    public._team_invite_is_admin()
    OR EXISTS (
      SELECT 1 FROM public.store_members sm
      WHERE sm.store_id = team_invites.store_id
        AND sm.user_id = (select auth.uid())
        AND sm.active
        AND sm.store_role IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public."Sitios" s
      WHERE s."UUID" = team_invites.store_id
        AND s."Editor" = (select auth.uid())
    )
  )
  WITH CHECK (
    public._team_invite_is_admin()
    OR EXISTS (
      SELECT 1 FROM public.store_members sm
      WHERE sm.store_id = team_invites.store_id
        AND sm.user_id = (select auth.uid())
        AND sm.active
        AND sm.store_role IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public."Sitios" s
      WHERE s."UUID" = team_invites.store_id
        AND s."Editor" = (select auth.uid())
    )
  );
CREATE POLICY "Store managers remove team invitations"
  ON public.team_invites
  FOR DELETE
  TO authenticated
  USING (
    public._team_invite_is_admin()
    OR EXISTS (
      SELECT 1 FROM public.store_members sm
      WHERE sm.store_id = team_invites.store_id
        AND sm.user_id = (select auth.uid())
        AND sm.active
        AND sm.store_role IN ('owner', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public."Sitios" s
      WHERE s."UUID" = team_invites.store_id
        AND s."Editor" = (select auth.uid())
    )
  );
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_invites TO authenticated;
