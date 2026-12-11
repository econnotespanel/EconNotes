import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DAILY_MISSION_REWARDS, missionReason } from '@/lib/gamification';

const migrationPath =
  'supabase/migrations/20261211230000_align_gamification_reward_reasons.sql';
const integrityMigrationPath =
  'supabase/migrations/20261211233000_gamification_reward_integrity.sql';

describe('gamification reward reason contract', () => {
  it('formats the daily mission reason expected by the reward RPC', () => {
    expect(missionReason('one_attempt', '2026-12-11')).toBe('mission:one_attempt:2026-12-11');
    expect(Object.keys(DAILY_MISSION_REWARDS)).toEqual([
      'daily_login',
      'one_attempt',
      'two_attempts',
      'one_material',
      'two_materials',
      'one_note',
      'points_30',
      'points_60',
    ]);
  });

  it('adds an explicit, capped and idempotent allowlist without rewriting point history', () => {
    const sql = fs.readFileSync(path.resolve(process.cwd(), migrationPath), 'utf8');

    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.claim_gamification_reward');
    expect(sql).toContain('PERFORM pg_advisory_xact_lock');
    expect(sql).toContain('public.credit_xp_atomic(');
    expect(sql).toContain('v_amount_to_award := LEAST(v_expected_amount, GREATEST(0, 100 - v_daily_total))');
    expect(sql).toContain("'mission:one_attempt:' || v_today_key");
    expect(sql).toContain("'mission_blitz_' || v_today_key");
    expect(sql).not.toMatch(/LIKE\s+'mission_%'/i);
    expect(sql).not.toMatch(/LIKE\s+'mission:%'/i);
    expect(sql).not.toMatch(/\b(?:UPDATE|DELETE)\s+public\.(?:user_points|point_events|xp_transactions)\b/i);
    expect(sql).not.toMatch(/\bINSERT\s+INTO\s+public\.(?:point_events|xp_transactions)\b/i);
  });

  it('limits activity repeats, binds retries to operation IDs, and shares the login cap', () => {
    const sql = fs.readFileSync(path.resolve(process.cwd(), integrityMigrationPath), 'utf8');
    const duplicateCheck = sql.indexOf('AND pe.transaction_id = v_transaction_id');
    const awardCall = sql.indexOf('FROM public.credit_xp_atomic(');

    expect(sql).toContain("v_reason = 'note_upload' THEN");
    expect(sql).toContain('v_expected_amount := 20;');
    expect(sql).toContain('v_max_per_day := 3;');
    expect(sql).toContain('IF v_reason_today_count >= v_max_per_day THEN');
    expect(sql).toContain("btrim(_request_id) !~ '^note:[A-Fa-f0-9]{8}-");
    expect(sql).toContain('n.user_id = v_uid');
    expect(duplicateCheck).toBeGreaterThan(-1);
    expect(duplicateCheck).toBeLessThan(awardCall);
    expect(sql).toContain('public.daily_activity_points_total(v_uid, v_today)');
    expect(sql).toContain('v_award := LEAST(10 + LEAST(v_streak * 2, 40), GREATEST(0, 100 - v_activity_total))');
    expect(sql).toContain("daily-login:' || v_uid::TEXT || ':' || to_char(v_today, 'YYYY-MM-DD')");
    expect(sql).toContain('public.is_approved_unbanned_user(v_uid)');
  });

  it('uses a narrow Trivia reason shape and rejects unverified Arena and focus rewards', () => {
    const sql = fs.readFileSync(path.resolve(process.cwd(), integrityMigrationPath), 'utf8');

    expect(sql).toContain("left(v_reason, 15) = 'mission_trivia_'");
    expect(sql).toContain("^mission_trivia_[0-9]{8}_q(0[1-9]|1[0-5])$");
    expect(sql).toContain('IF v_trivia_today_count >= 15 THEN');
    expect(sql).toContain('Study Arena ve odak ödülleri sunucu tarafından doğrulanamadığı için verilemiyor.');
    expect(sql).not.toMatch(/LIKE\s+'mission_%'/i);
    expect(sql).not.toMatch(/LIKE\s+'mission:%'/i);
    expect(sql).not.toMatch(/\b(?:UPDATE|DELETE)\s+public\.(?:point_events|xp_transactions)\b/i);
  });
});
