CREATE OR REPLACE FUNCTION public.daily_activity_points_total(_user_id UUID, _day DATE)
RETURNS INTEGER
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(pe.amount), 0)::INTEGER
  FROM public.point_events pe
  WHERE pe.user_id = _user_id
    AND pe.created_at >= (_day::TIMESTAMP AT TIME ZONE 'Europe/Istanbul')
    AND pe.created_at < ((_day + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul')
    AND (
      pe.reason IN (
        'daily_login',
        'note_upload',
        'study_complete',
        'kpss_attempt',
        'quiz_complete',
        'flashcard_session',
        'mission_checkin_' || to_char(_day, 'YYYY-MM-DD'),
        'mission_blitz_' || to_char(_day, 'YYYY-MM-DD'),
        'mission_match_' || to_char(_day, 'YYYY-MM-DD'),
        'mission_focus_' || to_char(_day, 'YYYY-MM-DD')
      )
      OR left(COALESCE(pe.reason, ''), 8) = 'mission:'
    );
$$;

REVOKE ALL ON FUNCTION public.daily_activity_points_total(UUID, DATE) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.claim_gamification_reward_core(
  _reason TEXT,
  _amount INTEGER,
  _request_id TEXT,
  _legacy BOOLEAN
)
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
  v_reason_today_count INTEGER := 0;
  v_max_per_day INTEGER := 3;
  v_award_result RECORD;
  v_mission_metric TEXT;
  v_mission_target INTEGER := 0;
  v_metric_count INTEGER := 0;
  v_request_id TEXT;
  v_transaction_id TEXT;
  v_note_id TEXT;
  v_unmapped_note_count INTEGER := 0;
  v_trivia_date TEXT;
  v_trivia_date_value DATE;
  v_trivia_today_count INTEGER := 0;
  v_is_trivia BOOLEAN := false;
  v_reason_is_daily_mission BOOLEAN := false;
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

  IF v_reason = 'daily_login' THEN
    v_expected_amount := 10;
    v_max_per_day := 1;
  ELSIF v_reason = 'note_upload' THEN
    v_expected_amount := 20;
    v_max_per_day := 3;
  ELSIF v_reason IN ('study_complete', 'kpss_attempt', 'quiz_complete', 'flashcard_session') THEN
    v_expected_amount := 15;
    v_max_per_day := 3;
  ELSIF v_reason = 'mission:daily_login:' || v_today_key THEN
    v_expected_amount := 5;
    v_mission_metric := 'login';
    v_mission_target := 1;
    v_reason_is_daily_mission := true;
  ELSIF v_reason = 'mission:one_attempt:' || v_today_key THEN
    v_expected_amount := 10;
    v_mission_metric := 'attempt';
    v_mission_target := 1;
    v_reason_is_daily_mission := true;
  ELSIF v_reason = 'mission:two_attempts:' || v_today_key THEN
    v_expected_amount := 15;
    v_mission_metric := 'attempt';
    v_mission_target := 2;
    v_reason_is_daily_mission := true;
  ELSIF v_reason = 'mission:one_material:' || v_today_key THEN
    v_expected_amount := 10;
    v_mission_metric := 'material';
    v_mission_target := 1;
    v_reason_is_daily_mission := true;
  ELSIF v_reason = 'mission:two_materials:' || v_today_key THEN
    v_expected_amount := 15;
    v_mission_metric := 'material';
    v_mission_target := 2;
    v_reason_is_daily_mission := true;
  ELSIF v_reason = 'mission:one_note:' || v_today_key THEN
    v_expected_amount := 20;
    v_mission_metric := 'note';
    v_mission_target := 1;
    v_reason_is_daily_mission := true;
  ELSIF v_reason = 'mission:points_30:' || v_today_key THEN
    v_expected_amount := 10;
    v_mission_metric := 'points';
    v_mission_target := 30;
    v_reason_is_daily_mission := true;
  ELSIF v_reason = 'mission:points_60:' || v_today_key THEN
    v_expected_amount := 20;
    v_mission_metric := 'points';
    v_mission_target := 60;
    v_reason_is_daily_mission := true;
  ELSIF left(v_reason, 15) = 'mission_trivia_' THEN
    IF v_reason !~ '^mission_trivia_[0-9]{8}_q(0[1-9]|1[0-5])$' THEN
      RAISE EXCEPTION 'Desteklenmeyen puan sebebi.';
    END IF;
    v_trivia_date := substring(v_reason FROM 16 FOR 8);
    IF to_char(to_date(v_trivia_date, 'YYYYMMDD'), 'YYYYMMDD') <> v_trivia_date THEN
      RAISE EXCEPTION 'Geçersiz bilgi yarışması tarihi.';
    END IF;
    v_trivia_date_value := to_date(v_trivia_date, 'YYYYMMDD');
    IF v_trivia_date_value > v_today THEN
      RAISE EXCEPTION 'Gelecek tarihli bilgi yarışması ödülü kabul edilmiyor.';
    END IF;
    IF _amount <> 25 THEN
      RAISE EXCEPTION 'Geçersiz bilgi yarışması ödülü.';
    END IF;
    v_expected_amount := 25;
    v_max_per_day := 1;
    v_is_trivia := true;
  ELSIF v_reason IN (
    'mission_checkin_' || v_today_key,
    'mission_blitz_' || v_today_key,
    'mission_match_' || v_today_key,
    'mission_focus_' || v_today_key
  ) THEN
    RAISE EXCEPTION 'Study Arena ve odak ödülleri sunucu tarafından doğrulanamadığı için verilemiyor.';
  ELSE
    RAISE EXCEPTION 'Desteklenmeyen puan sebebi.';
  END IF;

  IF NOT _legacy AND _amount <> v_expected_amount THEN
    RAISE EXCEPTION 'Puan ödülü miktarı geçersiz.';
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

  IF v_reason = 'note_upload' AND _legacy THEN
    SELECT COUNT(*)::INTEGER
    INTO v_reason_today_count
    FROM public.point_events pe
    WHERE pe.user_id = v_uid
      AND pe.reason = v_reason
      AND pe.created_at >= v_today_start
      AND pe.created_at < v_today_start + INTERVAL '1 day';

    SELECT COUNT(*)::INTEGER
    INTO v_unmapped_note_count
    FROM public.point_events pe
    WHERE pe.user_id = v_uid
      AND pe.reason = v_reason
      AND pe.created_at >= v_today_start
      AND pe.created_at < v_today_start + INTERVAL '1 day'
      AND (pe.transaction_id IS NULL OR left(pe.transaction_id, 4) <> 'gmr:');

    SELECT n.id::TEXT
    INTO v_note_id
    FROM public.notes n
    WHERE n.user_id = v_uid
      AND n.created_at >= v_today_start
      AND n.created_at < v_today_start + INTERVAL '1 day'
      AND NOT EXISTS (
        SELECT 1
        FROM public.point_events pe
        WHERE pe.user_id = v_uid
          AND pe.transaction_id = 'gmr:' || v_uid::TEXT || ':note_upload:note:' || n.id::TEXT
      )
    ORDER BY n.created_at, n.id
    OFFSET v_unmapped_note_count
    LIMIT 1;

    IF v_note_id IS NULL THEN
      SELECT COALESCE(up.points, 0)
      INTO v_current_points
      FROM public.user_points up
      WHERE up.user_id = v_uid;
      RETURN QUERY SELECT COALESCE(v_current_points, 0), 0, false;
      RETURN;
    END IF;

    v_request_id := 'note:' || v_note_id;
    v_transaction_id := 'gmr:' || v_uid::TEXT || ':' || v_reason || ':' || v_request_id;

    IF EXISTS (
      SELECT 1
      FROM public.point_events pe
      WHERE pe.user_id = v_uid
        AND pe.transaction_id = v_transaction_id
    ) OR EXISTS (
      SELECT 1
      FROM public.xp_transactions xt
      WHERE xt.user_id = v_uid
        AND xt.transaction_id = v_transaction_id
    ) THEN
      SELECT COALESCE(up.points, 0)
      INTO v_current_points
      FROM public.user_points up
      WHERE up.user_id = v_uid;
      RETURN QUERY SELECT COALESCE(v_current_points, 0), 0, true;
      RETURN;
    END IF;
  END IF;

  IF v_is_trivia AND EXISTS (
    SELECT 1
    FROM public.point_events pe
    WHERE pe.user_id = v_uid
      AND pe.reason = v_reason
  ) THEN
    SELECT COALESCE(up.points, 0)
    INTO v_current_points
    FROM public.user_points up
    WHERE up.user_id = v_uid;
    RETURN QUERY SELECT COALESCE(v_current_points, 0), 0, true;
    RETURN;
  END IF;

  IF v_reason_is_daily_mission AND EXISTS (
    SELECT 1
    FROM public.point_events pe
    WHERE pe.user_id = v_uid
      AND pe.reason = v_reason
      AND pe.created_at >= v_today_start
      AND pe.created_at < v_today_start + INTERVAL '1 day'
  ) THEN
    SELECT COALESCE(up.points, 0)
    INTO v_current_points
    FROM public.user_points up
    WHERE up.user_id = v_uid;
    RETURN QUERY SELECT COALESCE(v_current_points, 0), 0, true;
    RETURN;
  END IF;

  IF NOT _legacy THEN
    IF _request_id IS NULL OR length(btrim(_request_id)) NOT BETWEEN 1 AND 48
       OR _request_id !~ '^[A-Za-z0-9:_-]+$' THEN
      RAISE EXCEPTION 'Geçersiz puan işlem kimliği.';
    END IF;

    IF v_reason = 'note_upload' THEN
      IF btrim(_request_id) !~ '^note:[A-Fa-f0-9]{8}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{12}$' THEN
        RAISE EXCEPTION 'Not yükleme ödülü için not kimliği gerekli.';
      END IF;
      v_note_id := substring(btrim(_request_id) FROM 6);
      IF NOT EXISTS (
        SELECT 1
        FROM public.notes n
        WHERE n.id::TEXT = v_note_id
          AND n.user_id = v_uid
          AND n.created_at >= v_today_start
          AND n.created_at < v_today_start + INTERVAL '1 day'
      ) THEN
        RAISE EXCEPTION 'Not yükleme ödülü için bugünkü not bulunamadı.';
      END IF;
    END IF;

    v_transaction_id := 'gmr:' || v_uid::TEXT || ':' || v_reason || ':' || btrim(_request_id);

    IF EXISTS (
      SELECT 1
      FROM public.point_events pe
      WHERE pe.user_id = v_uid
        AND pe.transaction_id = v_transaction_id
    ) OR EXISTS (
      SELECT 1
      FROM public.xp_transactions xt
      WHERE xt.user_id = v_uid
        AND xt.transaction_id = v_transaction_id
    ) THEN
      SELECT COALESCE(up.points, 0)
      INTO v_current_points
      FROM public.user_points up
      WHERE up.user_id = v_uid;
      RETURN QUERY SELECT COALESCE(v_current_points, 0), 0, true;
      RETURN;
    END IF;
  END IF;

  IF v_is_trivia THEN
    SELECT COUNT(*)::INTEGER
    INTO v_trivia_today_count
    FROM public.point_events pe
    WHERE pe.user_id = v_uid
      AND pe.created_at >= v_today_start
      AND pe.created_at < v_today_start + INTERVAL '1 day'
      AND pe.reason ~ '^mission_trivia_[0-9]{8}_q(0[1-9]|1[0-5])$';

    IF v_trivia_today_count >= 15 THEN
      SELECT COALESCE(up.points, 0)
      INTO v_current_points
      FROM public.user_points up
      WHERE up.user_id = v_uid;
      RETURN QUERY SELECT COALESCE(v_current_points, 0), 0, false;
      RETURN;
    END IF;
  ELSE
    SELECT COUNT(*)::INTEGER
    INTO v_reason_today_count
    FROM public.point_events pe
    WHERE pe.user_id = v_uid
      AND pe.reason = v_reason
      AND pe.created_at >= v_today_start
      AND pe.created_at < v_today_start + INTERVAL '1 day';

    IF v_reason_today_count >= v_max_per_day THEN
      SELECT COALESCE(up.points, 0)
      INTO v_current_points
      FROM public.user_points up
      WHERE up.user_id = v_uid;
      RETURN QUERY SELECT
        COALESCE(v_current_points, 0),
        0,
        v_reason IN ('daily_login')
          OR v_reason_is_daily_mission;
      RETURN;
    END IF;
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
  END IF;

  v_daily_total := public.daily_activity_points_total(v_uid, v_today);
  v_amount_to_award := LEAST(
    CASE WHEN _legacy THEN LEAST(v_expected_amount, _amount) ELSE v_expected_amount END,
    GREATEST(0, 100 - v_daily_total)
  );

  SELECT COALESCE(up.points, 0)
  INTO v_current_points
  FROM public.user_points up
  WHERE up.user_id = v_uid;
  v_current_points := COALESCE(v_current_points, 0);

  IF v_amount_to_award <= 0 THEN
    RETURN QUERY SELECT v_current_points, 0, false;
    RETURN;
  END IF;

  IF _legacy AND v_reason <> 'note_upload' THEN
    SELECT COUNT(*)::INTEGER + 1
    INTO v_reason_today_count
    FROM public.point_events pe
    WHERE pe.user_id = v_uid
      AND pe.reason = v_reason
      AND pe.created_at >= v_today_start
      AND pe.created_at < v_today_start + INTERVAL '1 day';
    v_request_id := 'legacy:' || v_reason || ':' || v_today_key || ':' || v_reason_today_count::TEXT;
  ELSIF NOT _legacy THEN
    v_request_id := btrim(_request_id);
  END IF;

  v_transaction_id := 'gmr:' || v_uid::TEXT || ':' || v_reason || ':' || v_request_id;

  SELECT *
  INTO v_award_result
  FROM public.credit_xp_atomic(
    v_uid,
    v_amount_to_award,
    v_reason,
    CASE WHEN v_is_trivia THEN 'daily_trivia' ELSE 'activity' END,
    v_transaction_id,
    v_reason || ':' || v_today_key || ':' || v_request_id,
    jsonb_build_object('day', v_today_key, 'action', v_mission_metric, 'request_id', v_request_id)
  );

  RETURN QUERY SELECT
    v_award_result.points,
    v_award_result.awarded,
    COALESCE(v_award_result.already_credited, false);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_gamification_reward_core(TEXT, INTEGER, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.claim_gamification_reward(_reason TEXT, _amount INTEGER)
RETURNS TABLE(points INTEGER, awarded INTEGER, already_awarded BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT *
  FROM public.claim_gamification_reward_core(_reason, _amount, NULL, true);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_gamification_reward(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_gamification_reward(TEXT, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_gamification_reward_v2(
  _reason TEXT,
  _amount INTEGER,
  _request_id TEXT
)
RETURNS TABLE(points INTEGER, awarded INTEGER, already_awarded BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT *
  FROM public.claim_gamification_reward_core(_reason, _amount, _request_id, false);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_gamification_reward_v2(TEXT, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_gamification_reward_v2(TEXT, INTEGER, TEXT) TO authenticated;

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

  IF COALESCE(v_result.already_awarded, false) THEN
    RAISE EXCEPTION 'Bu görev ödülü zaten alındı.';
  END IF;
  IF COALESCE(v_result.awarded, 0) <= 0 THEN
    RAISE EXCEPTION 'Günlük puan kazanım sınırına ulaşıldı.';
  END IF;

  RETURN v_result.points;
END;
$$;

REVOKE ALL ON FUNCTION public.award_points(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_points(TEXT, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.award_daily_login()
RETURNS TABLE(awarded INTEGER, points INTEGER, current_streak INTEGER, longest_streak INTEGER, already_claimed BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.user_points;
  v_today DATE := (now() AT TIME ZONE 'Europe/Istanbul')::DATE;
  v_award INTEGER := 0;
  v_streak INTEGER := 1;
  v_activity_total INTEGER := 0;
  v_credit_result RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Oturum bulunamadı.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('xp_credit:' || v_uid::TEXT));
  PERFORM pg_advisory_xact_lock(hashtext('award_points:' || v_uid::TEXT || ':' || v_today::TEXT));

  INSERT INTO public.user_points (user_id)
  VALUES (v_uid)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT *
  INTO v_row
  FROM public.user_points up
  WHERE up.user_id = v_uid
  FOR UPDATE;

  IF v_row.last_login_date = v_today THEN
    RETURN QUERY SELECT 0, v_row.points, v_row.current_streak, v_row.longest_streak, true;
    RETURN;
  END IF;

  IF v_row.last_login_date = v_today - 1 THEN
    v_streak := v_row.current_streak + 1;
  ELSE
    v_streak := 1;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.point_events pe
    WHERE pe.user_id = v_uid
      AND pe.reason = 'daily_login'
      AND pe.created_at >= (v_today::TIMESTAMP AT TIME ZONE 'Europe/Istanbul')
      AND pe.created_at < ((v_today + 1)::TIMESTAMP AT TIME ZONE 'Europe/Istanbul')
  ) THEN
    UPDATE public.user_points
    SET current_streak = v_streak,
        longest_streak = GREATEST(longest_streak, v_streak),
        total_logins = total_logins + 1,
        last_login_date = v_today,
        updated_at = now()
    WHERE user_id = v_uid
    RETURNING * INTO v_row;

    RETURN QUERY SELECT 0, v_row.points, v_row.current_streak, v_row.longest_streak, true;
    RETURN;
  END IF;

  v_activity_total := public.daily_activity_points_total(v_uid, v_today);
  v_award := LEAST(10 + LEAST(v_streak * 2, 40), GREATEST(0, 100 - v_activity_total));

  UPDATE public.user_points
  SET current_streak = v_streak,
      longest_streak = GREATEST(longest_streak, v_streak),
      total_logins = total_logins + 1,
      last_login_date = v_today,
      updated_at = now()
  WHERE user_id = v_uid
  RETURNING * INTO v_row;

  IF v_award > 0 THEN
    SELECT *
    INTO v_credit_result
    FROM public.credit_xp_atomic(
      v_uid,
      v_award,
      'daily_login',
      'activity',
      'daily-login:' || v_uid::TEXT || ':' || to_char(v_today, 'YYYY-MM-DD'),
      'daily-login:' || to_char(v_today, 'YYYY-MM-DD'),
      jsonb_build_object('day', to_char(v_today, 'YYYY-MM-DD'), 'streak', v_streak)
    );
    v_award := COALESCE(v_credit_result.awarded, 0);
    v_row.points := COALESCE(v_credit_result.points, v_row.points);
  END IF;

  RETURN QUERY SELECT v_award, v_row.points, v_row.current_streak, v_row.longest_streak, false;
END;
$$;

REVOKE ALL ON FUNCTION public.award_daily_login() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_daily_login() TO authenticated;
