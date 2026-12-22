import { useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useLayoutEffect, useState, useCallback, useRef, type PointerEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { SUPPORT_MESSAGE_PREFIX } from '@/lib/support';
import './liquidDock.css';

const toggleMobileSidebar = () => {
  window.dispatchEvent(new CustomEvent('econnotes:toggle-sidebar'));
};

const tabs = [
  { id: 'home', label: 'Ana Sayfa', path: '/' },
  { id: 'notes', label: 'Notlar', path: '/notes' },
  { id: 'study', label: 'Stüdyo', path: '/study' },
  { id: 'messages', label: 'Mesajlar', path: '/messages' },
  { id: 'menu', label: 'Menü', path: '' },
];

const last = tabs.length - 1;
function tabIndex(path: string) {
  if (path === '/' || path === '/dashboard') return 0;
  const index = tabs.findIndex(item => item.path && (path === item.path || path.startsWith(item.path + '/')));
  return index < 0 ? last : index;
}

// Filled silhouettes have the same optical weight in both states. The document
// lines and fold are actual cutouts so light from behind the dock shows through.
const glyphs: Record<string, string> = {
  home: 'M2 10.5c0-.9.38-1.67 1.04-2.22l7.53-6.13a2.27 2.27 0 0 1 2.86 0l7.53 6.13A2.86 2.86 0 0 1 22 10.5v9.34A2.16 2.16 0 0 1 19.84 22h-4.49c-.66 0-1.15-.5-1.15-1.15v-5.1a2.2 2.2 0 0 0-4.4 0v5.1c0 .65-.49 1.15-1.15 1.15H4.16A2.16 2.16 0 0 1 2 19.84Z',
  notes: 'M6.6 1.25h6.68c.82 0 1.43.26 2 .83l4.41 4.41c.58.58.81 1.18.81 2v11.13a3.13 3.13 0 0 1-3.13 3.13H6.6a3.1 3.1 0 0 1-3.1-3.1V4.35a3.1 3.1 0 0 1 3.1-3.1ZM13.45 3.1v4.05a1.13 1.13 0 0 0 1.13 1.13h4.05ZM7.15 12a.9.9 0 0 0 .9.9h7.9a.9.9 0 1 0 0-1.8h-7.9a.9.9 0 0 0-.9.9Zm0 4.15a.9.9 0 0 0 .9.9h5.3a.9.9 0 1 0 0-1.8h-5.3a.9.9 0 0 0-.9.9Z',
  study: 'M.7 8.85a.96.96 0 0 1 0-1.7l10.2-4.8a2.6 2.6 0 0 1 2.2 0l10.2 4.8a.96.96 0 0 1 0 1.7l-10.2 4.8a2.6 2.6 0 0 1-2.2 0ZM4.3 12.35l5.9 2.75a4.2 4.2 0 0 0 3.6 0l5.9-2.75v4.35c0 2.2-3.5 4.15-7.7 4.15s-7.7-1.95-7.7-4.15ZM22.1 11a.9.9 0 0 0-.9.9v4.5a.9.9 0 0 0 1.8 0v-4.5a.9.9 0 0 0-.9-.9Z',
  messages: 'M12 2.25C5.74 2.25 1 6.3 1 11.36c0 2.57 1.23 4.87 3.22 6.51-.15 1.21-.89 2.43-1.87 3.51-.34.4-.12.97.43.97 2.44-.06 4.58-1.13 6.01-2.26 1.04.25 2.12.38 3.21.38 6.26 0 11-4.05 11-9.11S18.26 2.25 12 2.25Z',
  menu: 'M4 4.4h16a1.4 1.4 0 0 1 0 2.8H4a1.4 1.4 0 0 1 0-2.8Zm0 6.2h16a1.4 1.4 0 0 1 0 2.8H4a1.4 1.4 0 0 1 0-2.8Zm0 6.2h16a1.4 1.4 0 0 1 0 2.8H4a1.4 1.4 0 0 1 0-2.8Z',
};

// Each route mounts its own Layout. Carry only the lens position across that
// boundary, without a navigation delay, local storage or browser history state.
let handoff: { from: number; path: string; time: number } | undefined;

type Gesture = {
  pointer: number;
  x: number;
  y: number;
  bounds: DOMRect;
  dragging: boolean;
};

function positionAt(x: number, bounds: DOMRect) {
  return Math.max(0, Math.min(last, (x - bounds.left) * tabs.length / bounds.width - .5));
}

function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const check = () => {
      const editing = document.activeElement?.matches('input, textarea, [contenteditable="true"]');
      setVisible(!!editing && view.scale <= 1.05 && window.innerHeight - view.height > 110);
    };
    check();
    view.addEventListener('resize', check);
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', check);
    return () => {
      view.removeEventListener('resize', check);
      document.removeEventListener('focusin', check);
      document.removeEventListener('focusout', check);
    };
  }, []);
  return visible;
}

const MobileBottomNav = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const keyboard = useKeyboardVisible();
  const hidden = isSidebarOpen || keyboard;
  const wasOpen = useRef(false);
  const bar = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const consumeClick = useRef(false);
  const [preview, setPreview] = useState<number | null>(null);
  const active = tabIndex(pathname);

  // Okunmamış mesaj ve duyuru sayılarını dinle
  const fetchUnread = useCallback(async () => {
    if (!user) return;
    try {
      const { data: unreadMsgs } = await supabase
        .from('messages')
        .select('sender_id')
        .eq('receiver_id', user.id)
        .eq('is_read', false)
        .not('content', 'like', `${SUPPORT_MESSAGE_PREFIX}%`);

      if (unreadMsgs) {
        const uniqueSenders = new Set(unreadMsgs.map((m: { sender_id: string }) => m.sender_id));
        setUnreadMessages(uniqueSenders.size);
      }

      const { data: announcements } = await supabase.from('announcements').select('id');
      const { data: views } = await supabase
        .from('announcement_views')
        .select('announcement_id')
        .eq('user_id', user.id);
      const viewedIds = new Set((views || []).map((v: { announcement_id: string }) => v.announcement_id));
      setUnreadAnnouncements((announcements || []).filter((a) => !viewedIds.has(a.id)).length);
    } catch {
      // Sessizce devam et
    }
  }, [user]);

  useEffect(() => {
    fetchUnread();
    const interval = window.setInterval(fetchUnread, 120000);
    window.addEventListener('econnotes:announcements-updated', fetchUnread);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('econnotes:announcements-updated', fetchUnread);
    };
  }, [fetchUnread]);

  useEffect(() => {
    const handleStateChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ open: boolean }>;
      if (customEvent.detail && typeof customEvent.detail.open === 'boolean') {
        setIsSidebarOpen(customEvent.detail.open);
      }
    };

    window.addEventListener('econnotes:sidebar-state', handleStateChange as EventListener);
    return () => {
      window.removeEventListener('econnotes:sidebar-state', handleStateChange as EventListener);
    };
  }, []);

  // Restore keyboard focus only after the dock is visible again.
  useLayoutEffect(() => {
    if (wasOpen.current && !hidden && document.documentElement.dataset.econnotesTourActive !== 'true' &&
        !document.querySelector('[role="dialog"][data-state="open"]')) {
      bar.current?.querySelector<HTMLButtonElement>('[aria-controls="mobile-sidebar"]')?.focus({ preventScroll: true });
    }
    wasOpen.current = isSidebarOpen;
  }, [isSidebarOpen, hidden]);

  useLayoutEffect(() => {
    const move = handoff;
    handoff = undefined;
    const el = lens.current;
    if (!move || !el?.animate || move.path !== pathname || performance.now() - move.time > 1200 ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const distance = Math.abs(active - move.from);
    if (distance < .02) return;
    const at = (n: number, stretch = 1) => 'translate3d(' + n * 100 + '%,0,0) scaleX(' + stretch + ')';
    el.animate([
      { transform: at(move.from) },
      { transform: at((active + move.from) / 2, 1 + Math.min(.22, distance * .12)), offset: .5 },
      { transform: at(active) },
    ], { duration: 260 + 35 * distance, easing: 'cubic-bezier(.2,.8,.18,1.08)' });
  }, [active, pathname]);

  const activate = (index: number, from = active) => {
    const path = tabs[index].path;
    if (!path) {
      toggleMobileSidebar();
      return;
    }
    if (path !== pathname) {
      handoff = { from, path, time: performance.now() };
      navigate(path);
    }
  };

  const reset = useCallback(() => {
    gesture.current = null;
    setPreview(null);
    const el = bar.current;
    if (!el) return;
    delete el.dataset.pressed;
    delete el.dataset.dragging;
    el.style.removeProperty('--drag');
    el.style.removeProperty('--light');
  }, []);

  useEffect(() => {
    reset();
    window.addEventListener('blur', reset);
    window.addEventListener('resize', reset);
    return () => {
      window.removeEventListener('blur', reset);
      window.removeEventListener('resize', reset);
    };
  }, [pathname, hidden, reset]);

  const start = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0 || hidden) return;
    const bounds = e.currentTarget.getBoundingClientRect();
    const button = (e.target as Element).closest('button');
    if (!button || !bounds.width) return;
    consumeClick.current = false;
    // Keep the native click target and let the browser cancel a vertical pan.
    button.setPointerCapture?.(e.pointerId);
    gesture.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, bounds, dragging: false };
    e.currentTarget.dataset.pressed = 'true';
    e.currentTarget.style.setProperty('--light', (e.clientX - bounds.left) + 'px');
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const dx = Math.abs(e.clientX - g.x);
    const dy = Math.abs(e.clientY - g.y);
    if (!g.dragging) {
      if (Math.max(dx, dy) < 7) return;
      consumeClick.current = true;
      if (dy > dx) { reset(); return; }
      g.dragging = true;
      e.currentTarget.dataset.dragging = 'true';
      lens.current?.getAnimations?.().forEach(a => a.cancel());
    }
    const pos = positionAt(e.clientX, g.bounds);
    e.currentTarget.style.setProperty('--drag', (pos * 100) + '%');
    e.currentTarget.style.setProperty('--light', (e.clientX - g.bounds.left) + 'px');
    setPreview(Math.round(pos));
  };

  const finish = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    reset();
    if (!g.dragging) return;
    const { left, right, top, bottom } = g.bounds;
    if (e.clientX < left - 12 || e.clientX > right + 12 ||
        e.clientY < top - 22 || e.clientY > bottom + 22) return;
    const pos = positionAt(e.clientX, g.bounds);
    activate(Math.round(pos), pos);
  };

  const cancel = (e: PointerEvent<HTMLDivElement>) => {
    if (gesture.current?.pointer !== e.pointerId) return;
    consumeClick.current = true;
    reset();
  };

  return (
    <nav aria-label="Mobil Alt Menü" aria-hidden={hidden} className="econ-dock-anchor">
      <div className="econ-liquid-dock">
        <div className="econ-dock-track" ref={bar} onPointerDown={start} onPointerMove={move}
          onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}
          style={{ '--selected': active * 100 + '%' } as React.CSSProperties}>
          <div aria-hidden="true" className="econ-dock-lens" ref={lens} />
          {tabs.map((item, i) => {
            const badge = item.id === 'messages' ? unreadMessages : item.id === 'menu' ? unreadAnnouncements + unreadMessages : 0;
            return (
              <button key={item.id} type="button" className="econ-dock-tab" data-tour={'mobile-nav-' + item.id}
                data-highlight={(preview ?? active) === i} aria-current={active === i ? 'page' : undefined}
                aria-label={item.label} tabIndex={hidden ? -1 : 0}
                aria-expanded={item.id === 'menu' ? isSidebarOpen : undefined}
                aria-controls={item.id === 'menu' ? 'mobile-sidebar' : undefined}
                aria-description={badge ? badge + ' okunmamış bildirim' : undefined}
                onClick={e => {
                  if (consumeClick.current && e.detail > 0) { consumeClick.current = false; return; }
                  if (!hidden) activate(i);
                }}>
                <span className="econ-dock-symbol" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd">
                    {i === 0 && (
                      <defs>
                        <linearGradient id="econ-dock-blue" x1="0" y1="1" x2="1" y2="0">
                          <stop stopColor="#0093ff" />
                          <stop offset=".6" stopColor="#1ab1ff" />
                          <stop offset="1" stopColor="#50caff" />
                        </linearGradient>
                      </defs>
                    )}
                    <path d={glyphs[item.id]} />
                  </svg>
                  {badge > 0 && <span className="econ-dock-badge">{badge > 99 ? '99+' : badge}</span>}
                </span>
                <span className="econ-dock-label">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};

export default MobileBottomNav;
