import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding } from '@/contexts/OnboardingContext';
import { Bell, BellRing, Smartphone } from 'lucide-react';
import { useDevicePush } from '@/hooks/useDevicePush';
import {
  isMobileInstallPromptVisible,
  PWA_PROMPT_VISIBILITY_EVENT,
} from '@/lib/pwaInstall';

const DeviceNotificationBanner = () => {
  const { user } = useAuth();
  const { isTourOpen } = useOnboarding();
  const [visible, setVisible] = useState(false);
  const push = useDevicePush(user?.id);
  const isIOSWeb = push.status === 'install';
  const [help, setHelp] = useState(false);
  const dismissedKey = 'econnotes_notification_banner_dismissed:' + user?.id;
  const [pwaPromptOpen, setPwaPromptOpen] = useState<boolean>(() => isMobileInstallPromptVisible());
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    const handlePwaPromptVisibility = (e: Event) => {
      const custom = e as CustomEvent<{ open: boolean }>;
      if (custom.detail && typeof custom.detail.open === 'boolean') {
        setPwaPromptOpen(custom.detail.open);
      }
    };
    const handleSidebarState = (e: Event) => {
      const custom = e as CustomEvent<{ open: boolean }>;
      if (custom.detail && typeof custom.detail.open === 'boolean') {
        setIsSidebarOpen(custom.detail.open);
      }
    };

    window.addEventListener(PWA_PROMPT_VISIBILITY_EVENT, handlePwaPromptVisibility as EventListener);
    window.addEventListener('econnotes:sidebar-state', handleSidebarState as EventListener);
    return () => {
      window.removeEventListener(PWA_PROMPT_VISIBILITY_EVENT, handlePwaPromptVisibility as EventListener);
      window.removeEventListener('econnotes:sidebar-state', handleSidebarState as EventListener);
    };
  }, []);

  const prompt = isIOSWeb || (push.status === 'off' && typeof Notification !== 'undefined' &&
    Notification.permission === 'default');
  useEffect(() => {
    if (!user || !prompt || sessionStorage.getItem(dismissedKey)) return;
    const timer = window.setTimeout(() => setVisible(true), 1600);
    return () => window.clearTimeout(timer);
  }, [dismissedKey, prompt, user]);

  const handleDismiss = () => {
    sessionStorage.setItem(dismissedKey, 'true');
    setVisible(false);
  };

  if (!visible || !prompt || pwaPromptOpen || isSidebarOpen || isTourOpen) return null;

  return (
    <aside
      aria-label="Bildirim İzni"
      className="fixed bottom-[var(--dock-clearance,1rem)] left-3 right-3 sm:left-auto sm:right-6 z-[58] pointer-events-auto mx-auto max-w-sm rounded-2xl border border-primary/30 bg-card/95 p-3.5 shadow-2xl backdrop-blur-xl animate-in slide-in-from-bottom duration-300"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {isIOSWeb ? (
              <Smartphone className="h-4 w-4" />
            ) : (
              <BellRing className="h-4 w-4 animate-pulse" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">
              {isIOSWeb ? 'iPhone ve iPad' : 'Duyuru Bildirimleri'}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {isIOSWeb ? 'Ana ekrandan açın' : 'Duyuruları bu cihazda alın.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleDismiss}
            className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer rounded-lg hover:bg-muted/50 transition-colors"
            aria-label="Kapat"
          >
            Sonra
          </button>
          {isIOSWeb ? (
            <button
              type="button"
              onClick={() => setHelp(!help)}
              aria-expanded={help}
              className="h-8 px-3 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl shadow-sm flex items-center justify-center cursor-pointer transition-all active:scale-95"
            >
              <span>Nasıl Yapılır?</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={push.busy}
              onClick={push.enable}
              className="h-8 px-3 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 gap-1 rounded-xl shadow-sm flex items-center justify-center cursor-pointer transition-all active:scale-95 disabled:opacity-50"
            >
              <Bell className="h-3 w-3" />
              <span>İzin Ver</span>
            </button>
          )}
        </div>
      </div>
      {help && isIOSWeb && <p className="mt-2 text-xs leading-relaxed">{push.detail}</p>}
    </aside>
  );
};

export default DeviceNotificationBanner;
