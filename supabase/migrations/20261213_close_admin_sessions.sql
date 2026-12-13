-- admin_sessions let any signed-in customer read, edit and delete admin login records:
-- customers and admins share one Supabase login system, so "is signed in" was not enough.
-- The admin portal now uses the server's own session list, so nothing needs this access.
-- With row level security on and no policies, only the server can reach the table.
ALTER TABLE IF EXISTS public.admin_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_sessions_insert" ON public.admin_sessions;
DROP POLICY IF EXISTS "admin_sessions_select" ON public.admin_sessions;
DROP POLICY IF EXISTS "admin_sessions_update" ON public.admin_sessions;
DROP POLICY IF EXISTS "admin_sessions_delete" ON public.admin_sessions;
