import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { getPushStatus, pushMessages, setPush, subscribePush } from '@/lib/onesignal';
import { displayDeviceNotification } from '@/lib/showNotification';

export function useDevicePush(id?: string) {
  const status = useSyncExternalStore(subscribePush, () => getPushStatus(id), () => 'off' as const);
  const active = status === 'active';
  const busy = status === 'checking';
  const retry = ['identity', 'incomplete', 'unavailable', 'disableFailed'].includes(status);
  const label = active ? 'Açık' : busy ? 'Kontrol…' : retry ? 'Tekrar dene'
    : status === 'install' ? 'Kurulum' : status === 'blocked' ? 'Engelli' : 'Kapalı';

  const change = async (enable: boolean) => {
    if (!id || busy) return;
    const result = await setPush(id, enable);
    if (result === 'active') toast.success(pushMessages.active);
    else if (result === 'off') {
      if (enable) toast.info('Bildirim izni verilmedi.');
      else toast.success('Bu cihazda bildirimler kapatıldı.');
    } else toast.info(pushMessages[result], { duration: 8500 });
    return result;
  };

  return {
    status, label, active, busy, retry, detail: pushMessages[status],
    enable: () => change(true),
    disable: () => change(false),
    canTest: typeof Notification !== 'undefined' && Notification.permission === 'granted' &&
      (active || (retry && status !== 'disableFailed')),
  };
}

export async function testLocalNotification() {
  const shown = await displayDeviceNotification('EconNotes · Cihaz testi', {
    body: 'Bu cihazda yerel bildirim gösterimi çalışıyor.',
    tag: 'econnotes-local-test',
    data: { url: '/announcements' },
  });
  if (shown) toast.info('Yerel test istendi. Cihazınızın bildirim merkezini kontrol edin.');
  else toast.error('Bildirim gösterilemedi. Uygulama izinlerini kontrol edip tekrar deneyin.');
}
