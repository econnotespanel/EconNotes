CREATE OR REPLACE FUNCTION public.econnotes_is_system_open()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_system_open FROM public.public_system_status ORDER BY id LIMIT 1),
    true
  );
$$;

REVOKE ALL ON FUNCTION public.econnotes_is_system_open() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.econnotes_is_system_open()
  TO anon, authenticated, service_role, supabase_auth_admin;

CREATE OR REPLACE FUNCTION public.econnotes_maintenance_access_token_hook(event JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.econnotes_is_system_open() THEN
    RETURN jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 403,
        'message', 'EconNotes güncelleniyor. Lütfen daha sonra tekrar deneyin.'
      )
    );
  END IF;

  RETURN event;
END;
$$;

REVOKE ALL ON FUNCTION public.econnotes_maintenance_access_token_hook(JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.econnotes_maintenance_access_token_hook(JSONB)
  TO supabase_auth_admin;

DO $$
DECLARE
  target_table RECORD;
  gate_expression TEXT;
BEGIN
  FOR target_table IN
    SELECT table_name, row_security_enabled
    FROM (
      SELECT
        c.relname AS table_name,
        c.relrowsecurity AS row_security_enabled
      FROM pg_class AS c
      JOIN pg_namespace AS n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind IN ('r', 'p')
        AND c.relname <> 'public_system_status'
    ) AS public_tables
  LOOP
    gate_expression := 'public.econnotes_is_system_open()';
    IF target_table.table_name = 'system_settings' THEN
      gate_expression := gate_expression || ' OR public.is_admin(auth.uid())';
    END IF;

    IF target_table.row_security_enabled THEN
      EXECUTE format(
        'CREATE POLICY econnotes_maintenance_gate ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (%s) WITH CHECK (%s)',
        target_table.table_name,
        gate_expression,
        gate_expression
      );
    ELSE
      EXECUTE format(
        'ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',
        target_table.table_name
      );
      EXECUTE format(
        'CREATE POLICY econnotes_maintenance_gate ON public.%I FOR ALL TO anon, authenticated USING (%s) WITH CHECK (%s)',
        target_table.table_name,
        gate_expression,
        gate_expression
      );
    END IF;
  END LOOP;
END;
$$;

CREATE POLICY econnotes_maintenance_gate
ON storage.objects
AS RESTRICTIVE
FOR ALL
TO anon, authenticated
USING (public.econnotes_is_system_open())
WITH CHECK (public.econnotes_is_system_open());
