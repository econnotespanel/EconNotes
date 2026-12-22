import { supabase } from '@/integrations/supabase/client';
import { getNotificationCursorKey, isDeviceNotificationEnabled, setDeviceNotificationEnabled } from '@/lib/deviceNotifications';
import { isIOSDevice, isStandalonePwa } from '@/lib/pwaInstall';

type OneSignal = {
  init: (options: Record<string, unknown>) => Promise<void>;
  login: (id: string, jwt: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserJwt: (id: string, jwt: string) => Promise<void>;
  Notifications: {
    requestPermission: () => Promise<void>;
    addEventListener: (event: 'permissionChange', fn: () => void) => void;
  };
  User: {
    externalId?: string | null;
    addEventListener: (event: 'userJwtInvalidated', fn: (event: { externalId: string }) => void) => void;
    PushSubscription: {
      id?: string | null;
      token?: string | null;
      optedIn: boolean;
      optIn: () => Promise<void>;
      optOut: () => Promise<void>;
      addEventListener: (event: 'change', fn: () => void) => void;
    };
  };
};

declare global {
  interface Window {
    OneSignalDeferred?: Array<(sdk: OneSignal) => void | Promise<void>>;
  }
}

export const ONESIGNAL_APP_ID = 'ce5179d9-cf07-4115-b29a-a7d73713818d';
const ONESIGNAL_SAFARI_WEB_ID = 'web.onesignal.auto.3bb557bb-091e-4595-bac2-e40949e4ba5a';

export const pushMessages = {
  off: 'Bu cihazda bildirimleri açabilirsiniz.',
  checking: 'Cihaz kaydı kontrol ediliyor…',
  active: 'Bu cihaz duyurular için kayıtlı.',
  install: 'Safari’de Paylaş → Ana Ekrana Ekle’yi seçin. EconNotes’u simgesinden açıp bildirim izni verin. iOS veya iPadOS 16.4 ve üzeri gerekir.',
  unsupported: 'Bu tarayıcıda web bildirimleri kullanılamıyor.',
  origin: 'Bildirimleri açmak için https://econnotes.online adresini kullanın.',
  blocked: 'Bildirim izni engelli. Cihaz veya site ayarlarından EconNotes bildirimlerine izin verin.',
  identity: 'Cihaz hesabınıza bağlanamadı. Bildirim sunucusunun kimlik doğrulama ayarını kontrol edin.',
  unavailable: 'Bildirim servisine ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.',
  incomplete: 'Arka plan bildirim kaydı doğrulanamadı. Tekrar deneyin.',
  disableFailed: 'Bu cihazda bildirimler susturuldu. Sunucudaki abonelik kapatılamadı. Kapatmayı tekrar deneyin.',
};
export type PushStatus = keyof typeof pushMessages;
const listeners = new Set<() => void>();
let status: PushStatus = 'off';
let currentUser: string | undefined;
let connectedUser: string | undefined;
let sdk: OneSignal | undefined;
let pending: Promise<PushStatus> | undefined;
let generation = 0;
let initStarted = false;
let resolveReady: (value: OneSignal | null) => void;
const ready = new Promise<OneSignal | null>(resolve => { resolveReady = resolve; });

export function subscribePush(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(next: PushStatus) {
  status = next;
  listeners.forEach(fn => fn());
  return next;
}

function limitation(): PushStatus | undefined {
  if (typeof window === 'undefined') return 'unsupported';
  if (isIOSDevice() && !isStandalonePwa()) return 'install';
  if (!('Notification' in window) || !navigator.serviceWorker || window.isSecureContext === false) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (location.origin !== 'https://econnotes.online' && !import.meta.env.DEV) return 'origin';
}

export function getPushStatus(userId?: string): PushStatus {
  return userId && userId === currentUser ? status : limitation() ?? 'off';
}

function bounded<T>(task: Promise<T>, ms = 8000) {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('push_timeout')), ms);
  });
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
}

// The server takes the user ID from Auth. Discard stale responses after a switch.
async function identity(userId: string) {
  const { data, error } = await supabase.functions.invoke('push-identity', { body: {}, timeout: 8000 });
  if (error || data?.appId !== ONESIGNAL_APP_ID || data?.externalId !== userId ||
      typeof data.jwt !== 'string' || !data.jwt) throw new Error('push_identity');
  return data.jwt as string;
}

function registered(os: OneSignal, id: string) {
  const sub = os.User.PushSubscription;
  return connectedUser === id && os.User.externalId === id && sub.optedIn && !!sub.id && !!sub.token;
}

async function verify(os: OneSignal, id: string) {
  if (!registered(os, id) || !isDeviceNotificationEnabled(id)) return false;
  const reg = await bounded(navigator.serviceWorker.ready, 3500);
  return !!reg.active && !!await bounded(reg.pushManager.getSubscription(), 3000);
}

let refreshing = false;
async function renew(externalId: string) {
  if (!externalId || !sdk || currentUser !== externalId || refreshing) return;
  const epoch = generation;
  refreshing = true;
  try {
    const jwt = await identity(externalId);
    if (generation === epoch) await bounded(sdk.updateUserJwt(externalId, jwt));
  } catch {
    if (generation === epoch && isDeviceNotificationEnabled(externalId)) {
      connectedUser = undefined;
      publish('identity');
    }
  } finally {
    refreshing = false;
  }
}

function refresh() {
  if (!currentUser || pending || status === 'checking' || document.visibilityState === 'hidden') return;
  const issue = limitation();
  if (issue || Notification.permission !== 'granted') {
    publish(issue ?? 'off');
    return;
  }
  if (!isDeviceNotificationEnabled(currentUser)) {
    if (sdk?.User.PushSubscription.optedIn) void setPush(currentUser, false);
    else publish('off');
    return;
  }
  void setPush(currentUser, true, false);
}

export function initOneSignal() {
  if (typeof window === 'undefined' || initStarted) return;
  initStarted = true;
  const issue = limitation();
  if (issue && issue !== 'blocked') { resolveReady(null); return; }
  window.OneSignalDeferred ??= [];
  window.OneSignalDeferred.push(async os => {
    try {
      await os.init({
        appId: ONESIGNAL_APP_ID,
        safari_web_id: ONESIGNAL_SAFARI_WEB_ID,
        notifyButton: { enable: false },
        serviceWorkerPath: 'OneSignalSDKWorker.js',
        serviceWorkerParam: { scope: '/' },
        allowLocalhostAsSecureOrigin: import.meta.env.DEV,
      });
      os.User.addEventListener('userJwtInvalidated', e => void renew(e.externalId));
      os.User.PushSubscription.addEventListener('change', refresh);
      os.Notifications.addEventListener('permissionChange', refresh);
      sdk = os;
      resolveReady(os);
      refresh();
    } catch {
      resolveReady(null);
    }
  });
}

// Only one lifecycle owner. Navigating between pages never creates new logins.
export function watchDevicePush(userId: string) {
  currentUser = userId;
  publish(limitation() ?? 'off');
  refresh();
  window.addEventListener('online', refresh);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    window.removeEventListener('online', refresh);
    window.removeEventListener('focus', refresh);
    document.removeEventListener('visibilitychange', refresh);
    if (currentUser === userId) {
      generation++;
      currentUser = connectedUser = pending = undefined;
      publish('off');
    }
  };
}

export async function logoutOneSignalUser() {
  generation++;
  currentUser = connectedUser = pending = undefined;
  publish('off');
  if (initStarted) {
    try {
      const os = sdk ?? await bounded(ready, 1500);
      if (os) await bounded(os.logout(), 2500);
    } catch { /* Session cleanup must not block sign-out. */ }
  }
}

async function changeSubscription(id: string, enable: boolean, manual: boolean, epoch: number): Promise<PushStatus> {
  const issue = limitation();
  if (issue) return issue;
  if (enable && Notification.permission === 'default') {
    if (!manual) return 'off';
    // Stay in the tap handler. Safari drops user activation across network awaits.
    if (sdk) await bounded(sdk.Notifications.requestPermission(), 45000);
    else await bounded(Notification.requestPermission(), 45000);
    if (window.Notification.permission !== 'granted') return limitation() ?? 'off';
  }
  if (epoch !== generation) return 'off';
  if (!enable || manual) {
    if (enable) {
      const now = new Date(Date.now() - 30_000).toISOString();
      for (const type of ['announcements', 'notes'] as const) localStorage.setItem(getNotificationCursorKey(id, type), now);
    }
    setDeviceNotificationEnabled(id, enable);
  }
  const os = sdk ?? await bounded(ready);
  if (!os || epoch !== generation) return enable ? 'unavailable' : 'disableFailed';
  const sub = os.User.PushSubscription;
  if (!enable) {
    await bounded(sub.optOut());
    return sub.optedIn ? 'disableFailed' : 'off';
  }
  if (await verify(os, id)) return 'active';
  if (epoch !== generation) return 'off';
  const jwt = await identity(id);
  if (epoch !== generation) return 'off';
  await bounded(os.login(id, jwt));
  if (epoch !== generation) return 'off';
  connectedUser = id;
  if (Notification.permission !== 'granted') return limitation() ?? 'off';
  // An old OneSignal record can survive removal of the browser's subscription.
  // Recreate the endpoint via the SDK. optIn alone only flips the opt-out flag.
  const reg = await bounded(navigator.serviceWorker.ready, 4000);
  if (epoch !== generation) return 'off';
  if (!await bounded(reg.pushManager.getSubscription(), 3000)) {
    if (epoch !== generation || Notification.permission !== 'granted') return 'off';
    await bounded(os.Notifications.requestPermission());
  }
  if (epoch !== generation) return 'off';
  if (!sub.optedIn || !sub.token) await bounded(sub.optIn());
  // The browser endpoint and OneSignal subscription ID can arrive on separate ticks.
  const until = Date.now() + 5000;
  while (epoch === generation && Date.now() < until) {
    if (registered(os, id) && await verify(os, id)) return 'active';
  if (epoch !== generation) return 'off';
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  return 'incomplete';
}

export function setPush(id: string, enable: boolean, manual = true): Promise<PushStatus> {
  if (currentUser !== id) return Promise.resolve('off');
  if (pending) {
    // A phone may fire focus just before a tap. A background check must not swallow "Kapat".
    if (manual && !enable && status === 'active') return pending.then(() => setPush(id, false));
    return pending;
  }
  const epoch = generation;
  if (manual || status !== 'active') publish('checking');
  const task = changeSubscription(id, enable, manual, epoch)
    .catch((error): PushStatus => !enable ? 'disableFailed' :
      error?.message === 'push_identity' ? 'identity' : limitation() ?? 'unavailable')
    .then(next => {
      if (epoch !== generation) return 'off' as const;
      pending = undefined;
      return publish(next);
    });
  pending = task;
  return task;
}

export const sendOneSignalNotification = async (
  title: string,
  content: string,
  url: string = 'https://econnotes.online/announcements',
): Promise<{ success: boolean; reason?: string }> => {
  try {
    const { data, error } = await supabase.functions.invoke('send-notification', {
      body: { title, content, url },
    });

    if (error) {
      return { success: false, reason: 'Bildirim servisine ulaşılamadı.' };
    }

    if (!data?.success) {
      const reasons: Record<string, string> = {
        push_not_configured: 'Sunucudaki bildirim gönderim anahtarı eksik.',
        provider_auth: 'Bildirim servisi gönderim yetkisini doğrulayamadı.',
        no_subscribers: 'Bildirim alabilecek kayıtlı cihaz bulunamadı.',
      };
      return { success: false, reason: reasons[data?.reason] ?? 'Bildirim servisi isteği kabul etmedi.' };
    }
    return { success: true };
  } catch {
    return { success: false, reason: 'Bildirim gönderilemedi.' };
  }
};
