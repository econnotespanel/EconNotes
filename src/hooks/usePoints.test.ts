import { beforeEach, describe, expect, it, vi } from 'vitest';
import { awardPoints } from '@/hooks/usePoints';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: mocks.rpc },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

describe('awardPoints idempotency contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reuses the operation ID on retries and returns the server duplicate result', async () => {
    mocks.rpc
      .mockResolvedValueOnce({
        data: [{ points: 20, awarded: 20, already_awarded: false }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ points: 20, awarded: 0, already_awarded: true }],
        error: null,
      });

    const request = ['note_upload', 20, 'note:stable-note-id'] as const;
    const first = await awardPoints(...request);
    const retry = await awardPoints(...request);

    expect(mocks.rpc).toHaveBeenNthCalledWith(1, 'claim_gamification_reward_v2', {
      _reason: 'note_upload',
      _amount: 20,
      _request_id: 'note:stable-note-id',
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'claim_gamification_reward_v2', {
      _reason: 'note_upload',
      _amount: 20,
      _request_id: 'note:stable-note-id',
    });
    expect(first).toMatchObject({ awarded: 20, alreadyAwarded: false });
    expect(retry).toMatchObject({ awarded: 0, alreadyAwarded: true });
  });

  it('does not report a reward when the RPC fails', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('RPC failed') });

    await expect(awardPoints('note_upload', 20, 'note:stable-note-id')).resolves.toBeNull();
  });
});
