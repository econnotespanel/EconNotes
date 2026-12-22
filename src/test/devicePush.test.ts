import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));

let stop: (() => void) | undefined;
let push: typeof import('@/lib/onesignal');
let permission: NotificationPermission;
const registration = { active: {}, pushManager: { getSubscription: vi.fn() } };

async function setup(granted = false) {
  permission = granted ? 'granted' : 'default';
  let renew: (e: { externalId: string }) => Promise<void>;
  let changed: () => void;
  const subscription = {
    id: '', token: '', optedIn: false,
    optIn: vi.fn(async () => { Object.assign(subscription, { optedIn: true, id: 'device', token: 'browser' }); }),
    optOut: vi.fn(async () => { subscription.optedIn = false; }),
    addEventListener: vi.fn((_: string, fn: () => void) => { changed = fn; }),
  };
  const sdk = {
    init: vi.fn(),
    login: vi.fn(async (id: string) => { sdk.User.externalId = id; }),
    logout: vi.fn(),
    updateUserJwt: vi.fn(async () => {}),
    Notifications: { requestPermission: vi.fn(async () => { permission = 'granted'; }), addEventListener: vi.fn() },
    User: { externalId: '', PushSubscription: subscription,
      addEventListener: vi.fn((_: string, fn: typeof renew) => { renew = fn; }) },
  };
  push.initOneSignal();
  await window.OneSignalDeferred![0](sdk);
  stop = push.watchDevicePush('student');
  return { sdk, subscription, renew: renew!, changed: changed! };
}

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  localStorage.clear();
  vi.stubGlobal('OneSignalDeferred', []);
  vi.stubGlobal('navigator', { userAgent: 'Android', serviceWorker: { ready: Promise.resolve(registration) } });
  vi.stubGlobal('Notification', { get permission() { return permission; } });
  registration.pushManager.getSubscription.mockReset().mockResolvedValue({ endpoint: 'test' });
  push = await import('@/lib/onesignal');
  invoke.mockReset().mockResolvedValue({ data: { appId: push.ONESIGNAL_APP_ID, externalId: 'student', jwt: 'fixture' } });
});

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Device notifications', () => {
  it('prompts on tap, uses the authenticated identity, and rechecks device registration on resume', async () => {
    const { sdk, changed } = await setup();
    const task = push.setPush('student', true);
    expect(sdk.Notifications.requestPermission).toHaveBeenCalledOnce();
    expect(push.getPushStatus('student')).toBe('checking');
    expect(await task).toBe('active');
    expect(sdk.login).toHaveBeenCalledWith('student', 'fixture');
    expect(invoke).toHaveBeenCalledWith('push-identity', expect.objectContaining({ body: {} }));
    changed();
    await vi.advanceTimersByTimeAsync(1);
    expect(invoke).toHaveBeenCalledOnce();
    expect(await push.setPush('student', false)).toBe('off');
    expect(sdk.User.PushSubscription.optOut).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event('focus'));
    expect(push.getPushStatus('student')).toBe('off');
  });

  it('does not report success from permission or optedIn alone', async () => {
    const { subscription } = await setup();
    subscription.optIn.mockImplementationOnce(async () => { subscription.optedIn = true; });
    const task = push.setPush('student', true);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await task).toBe('incomplete');
    expect(await push.setPush('student', true)).toBe('active');
  });

  it('does not call login for an unavailable or mismatched identity', async () => {
    const { sdk } = await setup();
    invoke.mockResolvedValueOnce({ error: new Error('offline') });
    expect(await push.setPush('student', true)).toBe('identity');
    invoke.mockResolvedValueOnce({ data: { appId: push.ONESIGNAL_APP_ID, externalId: 'another', jwt: 'fixture' } });
    expect(await push.setPush('student', true)).toBe('identity');
    expect(sdk.login).not.toHaveBeenCalled();
    expect(await push.setPush('student', true)).toBe('active');
  });

  it('renews only the current signed-in user and discards callbacks after sign-out', async () => {
    const { sdk, renew } = await setup(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(push.getPushStatus('student')).toBe('active');
    renew({ externalId: 'other' });
    renew({ externalId: 'student' });
    await vi.advanceTimersByTimeAsync(1);
    expect(sdk.updateUserJwt).toHaveBeenCalledWith('student', 'fixture');
    await push.logoutOneSignalUser();
    renew({ externalId: 'student' });
    expect(sdk.updateUserJwt).toHaveBeenCalledOnce();
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('requires an actual browser endpoint and handles late subscription events', async () => {
    registration.pushManager.getSubscription.mockResolvedValue(null);
    const { changed } = await setup(true);
    await vi.advanceTimersByTimeAsync(6000);
    expect(push.getPushStatus('student')).toBe('incomplete');
    registration.pushManager.getSubscription.mockResolvedValue({ endpoint: 'test' });
    changed();
    await vi.advanceTimersByTimeAsync(1);
    expect(push.getPushStatus('student')).toBe('active');
  });

  it('guides iPad Safari in desktop mode to the Home Screen before requesting permission', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 });
    stop = push.watchDevicePush('student');
    expect(await push.setPush('student', true)).toBe('install');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('respects permission rejection and a previous device opt-out', async () => {
    localStorage.setItem('econnotes-device-notifications:student', 'false');
    const { subscription } = await setup(true);
    expect(push.getPushStatus('student')).toBe('off');
    permission = 'denied';
    expect(await push.setPush('student', true)).toBe('blocked');
    expect(subscription.optIn).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
});
