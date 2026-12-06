CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND _user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = auth.uid()
        AND role = _role
    )
$$;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

REVOKE INSERT, UPDATE ON public.lexia_messages FROM authenticated;
GRANT SELECT, DELETE ON public.lexia_messages TO authenticated;
GRANT ALL ON public.lexia_messages TO service_role;

DROP POLICY IF EXISTS own_messages ON public.lexia_messages;
DROP POLICY IF EXISTS own_messages_select ON public.lexia_messages;
DROP POLICY IF EXISTS own_messages_delete ON public.lexia_messages;

CREATE POLICY own_messages_select
  ON public.lexia_messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lexia_threads t
      WHERE t.id = thread_id
        AND t.user_id = auth.uid()
    )
  );

CREATE POLICY own_messages_delete
  ON public.lexia_messages
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lexia_threads t
      WHERE t.id = thread_id
        AND t.user_id = auth.uid()
    )
  );