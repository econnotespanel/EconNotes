CREATE OR REPLACE FUNCTION public.claim_note_download_quota(_user_id UUID, _note_id UUID)
RETURNS TABLE(allowed BOOLEAN, already_downloaded BOOLEAN, remaining INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := COALESCE(
    NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    ''
  );
  v_quota RECORD;
  v_existing BOOLEAN;
BEGIN
  IF v_role <> 'service_role' THEN
    RAISE EXCEPTION 'Yetkisiz işlem.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.notes WHERE id = _note_id) THEN
    RAISE EXCEPTION 'Not bulunamadı.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('note_download_quota:' || _user_id::TEXT));

  SELECT EXISTS (
    SELECT 1 FROM public.note_downloads WHERE note_id = _note_id AND user_id = _user_id
  ) INTO v_existing;

  SELECT * INTO v_quota FROM public.get_download_quota(_user_id);

  IF v_existing THEN
    RETURN QUERY SELECT true, true, COALESCE(v_quota.remaining, 0);
    RETURN;
  END IF;

  IF NOT COALESCE(v_quota.can_download, false) THEN
    RETURN QUERY SELECT false, false, COALESCE(v_quota.remaining, 0);
    RETURN;
  END IF;

  INSERT INTO public.note_downloads (note_id, user_id)
  VALUES (_note_id, _user_id)
  ON CONFLICT (note_id, user_id) DO NOTHING;

  RETURN QUERY SELECT true, false,
    CASE WHEN COALESCE(v_quota.is_admin, false) OR v_quota.remaining >= 999
      THEN COALESCE(v_quota.remaining, 0)
      ELSE GREATEST(COALESCE(v_quota.remaining, 0) - 1, 0) END;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_note_download_quota(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_note_download_quota(UUID, UUID) TO service_role;