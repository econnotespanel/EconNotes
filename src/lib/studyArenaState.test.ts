import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import {
  claimDailyCheckIn,
  recordDailyBlitzResult,
  recordFocusSessionComplete,
  recordMatchClear,
} from '@/lib/studyArenaState';
import { todayKey } from '@/lib/gamification';

const mocks = vi.hoisted(() => ({
  awardPoints: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock('@/hooks/usePoints', () => ({
  awardPoints: mocks.awardPoints,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      updateUser: mocks.updateUser,
    },
  },
}));

const user = { id: 'arena-test-user', user_metadata: {} } as User;
const successfulAward = (points: number, awarded: number) => ({
  points,
  awarded,
  alreadyAwarded: false,
});

describe('Study Arena reward reporting', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mocks.updateUser.mockResolvedValue({ data: { user }, error: null });
  });

  it('does not claim the check-in or report XP when the server rejects the award', async () => {
    mocks.awardPoints.mockResolvedValue(null);

    const result = await claimDailyCheckIn(user);

    expect(result).toMatchObject({ ok: false, awardFailed: true, xp: 0 });
    expect(mocks.awardPoints).toHaveBeenCalledWith(
      `mission_checkin_${todayKey()}`,
      10,
      `mission_checkin_${todayKey()}`,
    );
    expect(localStorage.getItem('econnotes_study_arena_v1_arena-test-user')).toBeNull();
  });

  it('uses the canonical blitz reason and reports only the amount actually awarded', async () => {
    mocks.awardPoints.mockResolvedValue(successfulAward(122, 22));

    const result = await recordDailyBlitzResult(user, 2, 5, 1, [true, true, false, false, false]);

    expect(mocks.awardPoints).toHaveBeenCalledWith(
      `mission_blitz_${todayKey()}`,
      22,
      `mission_blitz_${todayKey()}`,
    );
    expect(result).toMatchObject({ xpAwarded: 22, awardFailed: false });
  });

  it('reports a failed match reward without presenting XP as earned', async () => {
    mocks.awardPoints.mockResolvedValue(null);

    const result = await recordMatchClear(user, 12.4);

    expect(mocks.awardPoints).toHaveBeenCalledWith(
      `mission_match_${todayKey()}`,
      25,
      `mission_match_${todayKey()}`,
    );
    expect(result).toMatchObject({ xpAwarded: 0, awardFailed: true });
  });

  it('retries a previously uncredited focus reward and reports actual XP', async () => {
    mocks.awardPoints.mockResolvedValue(successfulAward(130, 30));

    const result = await recordFocusSessionComplete(user, 25);

    expect(mocks.awardPoints).toHaveBeenCalledWith(
      `mission_focus_${todayKey()}`,
      30,
      `mission_focus_${todayKey()}`,
    );
    expect(result).toMatchObject({ xpAwarded: 30, awardFailed: false });
  });
});
