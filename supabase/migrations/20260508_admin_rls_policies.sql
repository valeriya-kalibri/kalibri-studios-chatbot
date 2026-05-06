-- Allow admin-role users to read all rows across monitoring tables.
-- knowledge_queries has RLS enabled with an owner-only policy — admins were
-- getting empty results. chat_sessions and chat_events get policies added
-- defensively in case RLS is enabled on them in future.

-- knowledge_queries (RLS confirmed enabled — owner policy already exists)
DROP POLICY IF EXISTS "admin_select_knowledge_queries" ON public.knowledge_queries;
CREATE POLICY "admin_select_knowledge_queries"
  ON public.knowledge_queries FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- chat_sessions — add admin read policy (safe even if RLS is not yet enabled)
DROP POLICY IF EXISTS "admin_select_chat_sessions" ON public.chat_sessions;
CREATE POLICY "admin_select_chat_sessions"
  ON public.chat_sessions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- chat_events — add admin read policy
DROP POLICY IF EXISTS "admin_select_chat_events" ON public.chat_events;
CREATE POLICY "admin_select_chat_events"
  ON public.chat_events FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );
