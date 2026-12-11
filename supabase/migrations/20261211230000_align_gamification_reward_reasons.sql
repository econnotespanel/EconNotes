CREATE OR REPLACE FUNCTION public.claim_gamification_reward(_reason TEXT, _amount INTEGER)
RETURNS TABLE(points INTEGER, awarded INTEGER, already_awarded BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_today DATE := (now() AT TIME ZONE 'Europe/Istanbul')::DATE;
  v_today_key TEXT;
  v_today_start TIMESTAMPTZ;
  v_reason TEXT := lower(btrim(COALESCE(_reason, '')));
  v_expected_amount INTEGER := 0;
  v_amount_to_award INTEGER := 0;
  v_daily_total INTEGER := 0;
  v_current_points INTEGER := 0;
  v_award_result RECORD;
  v_reason_occurrence INTEGER := 1;
  v_mission_metric TEXT;
  v_mission_target INTEGER := 0;
  v_metric_count INTEGER := 0;
  v_mission_reasons TEXT[];
  v_counted_reasons TEXT[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Oturum bulunamadı.';
  END IF;
  IF NOT public.is_approved_unbanned_user(v_uid) THEN
    RAISE EXCEPTION 'Hesabınız bu işlem için onaylı değil.';
  END IF;
  IF v_reason = '' OR _amount IS NULL OR _amount <= 0 THEN
    RAISE EXCEPTION 'Geçersiz puan ödülü.';
  END IF;

  v_today_key := to_char(v_today, 'YYYY-MM-DD');
  v_today_start := v_today::TIMESTAMP AT TIME ZONE 'Europe/Istanbul';
  v_mission_reasons := ARRAY[
    'mission:daily_login:' || v_today_key,
    'mission:one_attempt:' || v_today_key,
    'mission:two_attempts:' || v_today_key,
    'mission:one_material:' || v_today_key,
    'mission:two_materials:' || v_today_key,
    'mission:one_note:' || v_today_key,
    'mission:points_30:' || v_today_key,
    'mission:points_60:' || v_today_key
  ];

  IF v_reason = 'daily_login' THEN
    v_expected_amount := 10;
  ELSIF v_reason = 'note_upload' THEN
    v_expected_amount := 20;
  ELSIF v_reason IN ('study_complete', 'kpss_attempt', 'quiz_complete', 'flashcard_session') THEN
    v_expected_amount := 15;
  ELSIF v_reason = 'mission:daily_login:' || v_today_key THEN
    v_expected_amount := 5;
    v_mission_metric := 'login';
    v_mission_target := 1;
  ELSIF v_reason = 'mission:one_attempt:' || v_today_key THEN
    v_expected_amount := 10;
    v_mission_metric := 'attempt';
    v_mission_target := 1;
  ELSIF v_reason = 'mission:two_attempts:' || v_today_key THEN
    v_expected_amount := 15;
    v_mission_metric := 'attempt';
    v_mission_target := 2;
  ELSIF v_reason = 'mission:one_material:' || v_today_key THEN
    v_expected_amount := 10;
    v_mission_metric := 'material';
    v_mission_target := 1;
  ELSIF v_reason = 'mission:two_materials:' || v_today_key THEN
    v_expected_amount := 15;
    v_mission_metric := 'material';
    v_mission_target := 2;
  ELSIF v_reason = 'mission:one_note:' || v_today_key THEN
    v_expected_amount := 20;
    v_mission_metric := 'note';
    v_mission_target := 1;
  ELSIF v_reason = 'mission:points_30:' || v_today_key THEN
    v_expected_amount := 10;
    v_mission_metric := 'points';
    v_mission_target := 30;
  ELSIF v_reason = 'mission:points_60:' || v_today_key THEN
    v_expected_amount := 20;
    v_mission_metric := 'points';
    v_mission_target := 60;
  ELSIF v_reason = 'mission_checkin_' || v_today_key THEN
    IF _amount NOT IN (10, 15, 20, 25, 30, 35, 50) THEN
      RAISE EXCEPTION 'Geçersiz günlük seri ödülü.';
    END IF;
    v_expected_amount := _amount;
  ELSIF v_reason = 'mission_blitz_' || v_today_key THEN
    IF _amount NOT IN (15, 16, 22, 28, 34, 45) THEN
      RAISE EXCEPTION 'Geçersiz düello ödülü.';
    END IF;
    v_expected_amount := _amount;
  ELSIF v_reason = 'mission_match_' || v_today_key THEN
    IF _amount <> 25 THEN
      RAISE EXCEPTION 'Geçersiz eşleştirme ödülü.';
    END IF;
    v_expected_amount := 25;
  ELSIF v_reason = 'mission_focus_' || v_today_key THEN
    IF _amount NOT IN (20, 30, 35) THEN
      RAISE EXCEPTION 'Geçersiz odak ödülü.';
    END IF;
    v_expected_amount := _amount;
  ELSE
    RAISE EXCEPTION 'Desteklenmeyen puan sebebi.';
  END IF;

  IF v_mission_metric IS NOT NULL AND _amount <> v_expected_amount THEN
    RAISE EXCEPTION 'Görev puan miktarı geçersiz.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('xp_credit:' || v_uid::TEXT));
  PERFORM pg_advisory_xact_lock(hashtext('award_points:' || v_uid::TEXT || ':' || v_today::TEXT));

  INSERT INTO public.user_points (user_id)
  VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;

  PERFORM 1
  FROM public.user_points up
  WHERE up.user_id = v_uid
  FOR UPDATE;

  IF EXISTS (
    SELECT 1
    FROM public.point_events pe
    WHERE pe.user_id = v_uid
      AND pe.reason = v_reason
      AND (pe.created_at AT TIME ZONE 'Europe/Istanbul')::DATE = v_today
  ) THEN
    SELECT COALESCE(up.points, 0)
    INTO v_current_points
    FROM public.user_points up
    WHERE up.user_id = v_uid;

    RETURN QUERY SELECT COALESCE(v_current_points, 0), 0, true;
    RETURN;
  END IF;

  IF v_mission_metric IS NOT NULL THEN
    IF v_mission_metric = 'login' THEN
      SELECT CASE WHEN up.last_login_date = v_today THEN 1 ELSE 0 END
      INTO v_metric_count
      FROM public.user_points up
      WHERE up.user_id = v_uid;
    ELSIF v_mission_metric = 'attempt' THEN
      SELECT COUNT(*)::INTEGER
      INTO v_metric_count
      FROM public.kpss_attempts ka
      WHERE ka.user_id = v_uid
        AND ka.created_at >= v_today_start
        AND ka.created_at < v_today_start + INTERVAL '1 day';
    ELSIF v_mission_metric = 'material' THEN
      SELECT (
        (SELECT COUNT(*) FROM public.kpss_materials km
         WHERE km.user_id = v_uid
           AND km.created_at >= v_today_start
           AND km.created_at < v_today_start + INTERVAL '1 day')
        +
        (SELECT COUNT(*) FROM public.study_materials sm
         WHERE sm.user_id = v_uid
           AND sm.created_at >= v_today_start
           AND sm.created_at < v_today_start + INTERVAL '1 day')
      )::INTEGER
      INTO v_metric_count;
    ELSIF v_mission_metric = 'note' THEN
      SELECT COUNT(*)::INTEGER
      INTO v_metric_count
      FROM public.notes n
      WHERE n.user_id = v_uid
        AND n.created_at >= v_today_start
        AND n.created_at < v_today_start + INTERVAL '1 day';
    ELSIF v_mission_metric = 'points' THEN
      SELECT COALESCE(SUM(pe.amount), 0)::INTEGER
      INTO v_metric_count
      FROM public.point_events pe
      WHERE pe.user_id = v_uid
        AND pe.created_at >= v_today_start
        AND pe.created_at < v_today_start + INTERVAL '1 day'
        AND left(COALESCE(pe.reason, ''), 8) <> 'mission:';
    END IF;

    IF COALESCE(v_metric_count, 0) < v_mission_target THEN
      RAISE EXCEPTION 'Günlük görev henüz tamamlanmadı.';
    END IF;
  ELSIF v_reason IN ('daily_login', 'note_upload', 'study_complete', 'kpss_attempt', 'quiz_complete', 'flashcard_session') THEN
    v_expected_amount := LEAST(v_expected_amount, _amount);
  END IF;

  v_counted_reasons := ARRAY[
    'daily_login',
    'note_upload',
    'study_complete',
    'kpss_attempt',
    'quiz_complete',
    'flashcard_session',
    'mission_checkin_' || v_today_key,
    'mission_blitz_' || v_today_key,
    'mission_match_' || v_today_key,
    'mission_focus_' || v_today_key
  ] || v_mission_reasons;

  SELECT COALESCE(SUM(pe.amount), 0)::INTEGER
  INTO v_daily_total
  FROM public.point_events pe
  WHERE pe.user_id = v_uid
    AND pe.created_at >= v_today_start
    AND pe.created_at < v_today_start + INTERVAL '1 day'
    AND (
      pe.reason = ANY(v_counted_reasons)
      OR left(COALESCE(pe.reason, ''), 8) = 'mission:'
    );

  v_amount_to_award := LEAST(v_expected_amount, GREATEST(0, 100 - v_daily_total));

  SELECT COALESCE(up.points, 0)
  INTO v_current_points
  FROM public.user_points up
  WHERE up.user_id = v_uid;
  v_current_points := COALESCE(v_current_points, 0);

  IF v_amount_to_award <= 0 THEN
    RETURN QUERY SELECT v_current_points, 0, false;
    RETURN;
  END IF;

  SELECT COUNT(*)::INTEGER + 1
  INTO v_reason_occurrence
  FROM public.point_events pe
  WHERE pe.user_id = v_uid
    AND pe.reason = v_reason;

  SELECT *
  INTO v_award_result
  FROM public.credit_xp_atomic(
    v_uid,
    v_amount_to_award,
    v_reason,
    'activity',
    'gamification:' || v_uid::TEXT || ':' || v_reason || ':' || v_reason_occurrence::TEXT,
    v_reason || ':' || v_today_key || ':' || v_reason_occurrence::TEXT,
    jsonb_build_object('day', v_today_key, 'action', v_mission_metric)
  );

  RETURN QUERY SELECT
    v_award_result.points,
    v_award_result.awarded,
    COALESCE(v_award_result.already_credited, false);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_gamification_reward(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_gamification_reward(TEXT, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.award_points(_reason TEXT, _amount INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result RECORD;
BEGIN
  SELECT *
  INTO v_result
  FROM public.claim_gamification_reward(_reason, _amount);

  IF COALESCE(v_result.already_awarded, false) OR COALESCE(v_result.awarded, 0) <= 0 THEN
    RAISE EXCEPTION 'Puan ödülü zaten alındı veya günlük sınır doldu.';
  END IF;

  RETURN v_result.points;
END;
$$;

REVOKE ALL ON FUNCTION public.award_points(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_points(TEXT, INTEGER) TO authenticated;
