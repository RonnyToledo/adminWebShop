-- 03_policies_owner_requests.sql | Run THIRD.
DROP POLICY IF EXISTS "Users read their owner requests" ON public.owner_requests;
DROP POLICY IF EXISTS "Users submit their own owner requests" ON public.owner_requests;
DROP POLICY IF EXISTS "Platform administrators review owner requests" ON public.owner_requests;
DROP POLICY IF EXISTS "Users or store managers remove pending owner requests" ON public.owner_requests;
CREATE POLICY "Users read their owner requests"
  ON public.owner_requests
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()) OR public._team_invite_is_admin());
CREATE POLICY "Users submit their own owner requests"
  ON public.owner_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND rejection_reason IS NULL
  );
CREATE POLICY "Platform administrators review owner requests"
  ON public.owner_requests
  FOR UPDATE
  TO authenticated
  USING (public._team_invite_is_admin())
  WITH CHECK (public._team_invite_is_admin());
CREATE POLICY "Users or store managers remove pending owner requests"
  ON public.owner_requests
  FOR DELETE
  TO authenticated
  USING (
    (user_id = (select auth.uid()) AND status = 'pending')
    OR public._team_invite_is_admin()
    OR (
      status = 'pending'
      AND EXISTS (
        SELECT 1
        FROM public.store_members target_membership
        JOIN public.store_members actor_membership
          ON actor_membership.store_id = target_membership.store_id
        WHERE target_membership.user_id = owner_requests.user_id
          AND target_membership.active
          AND actor_membership.user_id = (select auth.uid())
          AND actor_membership.active
          AND actor_membership.store_role IN ('owner', 'admin')
      )
    )
  );
GRANT SELECT, INSERT, UPDATE, DELETE ON public.owner_requests TO authenticated;
