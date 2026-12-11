import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DailyMissions from '@/components/DailyMissions';

const mocks = vi.hoisted(() => ({
  awardPoints: vi.fn(),
  from: vi.fn(),
  user: { id: 'daily-mission-test-user' },
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mocks.user }),
}));

vi.mock('@/hooks/usePoints', () => ({
  awardPoints: mocks.awardPoints,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: mocks.from },
}));

vi.mock('@/lib/gamification', () => ({
  missionReason: (key: string, day = '2026-12-11') => `mission:${key}:${day}`,
  missionsForWeek: () => [
    { key: 'one_attempt', label: 'Bir deneme tamamla.', metric: 'attempt', target: 1, reward: 10 },
  ],
  todayKey: () => '2026-12-11',
  weekKey: () => '2026-W50',
}));

vi.mock('sonner', () => ({
  toast: {
    error: mocks.toastError,
    info: mocks.toastInfo,
    success: mocks.toastSuccess,
  },
}));

const makeQuery = (table: string) => {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    gte: vi.fn(),
    maybeSingle: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.gte.mockResolvedValue({ data: table === 'kpss_attempts' ? [{ id: 'attempt-1' }] : [] });
  query.maybeSingle.mockResolvedValue({ data: { last_login_date: null } });
  return query;
};

describe('DailyMissions reward feedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockImplementation((table: string) => makeQuery(table));
  });

  it('does not show success when the reward request fails', async () => {
    mocks.awardPoints.mockResolvedValue(null);
    render(<DailyMissions />);

    fireEvent.click(await screen.findByRole('button', { name: 'Bonusu al' }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('shows the server-awarded amount rather than the requested amount', async () => {
    mocks.awardPoints.mockResolvedValue({
      points: 95,
      awarded: 5,
      alreadyAwarded: false,
    });
    render(<DailyMissions />);

    fireEvent.click(await screen.findByRole('button', { name: 'Bonusu al' }));

    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
    expect(mocks.awardPoints).toHaveBeenCalledWith(
      'mission:one_attempt:2026-12-11',
      10,
      'mission:one_attempt:2026-12-11',
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'Görev tamamlandı. +5 bonus puan.',
      { description: 'Toplam puanın: 95' },
    );
  });
});
