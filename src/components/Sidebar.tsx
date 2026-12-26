import './mobileGlass.css';
import WinterSnow from './WinterSnow';
import { WinterGarland } from './WinterFrame';
import { useAuth } from '@/contexts/AuthContext';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Home,
  CalendarDays,
  ChevronDown,
  CirclePlay,
  FileText,
  Megaphone,
  MessageSquare,
  X,
  Bot,
  Video,
  GraduationCap,
  Target,
  Sparkles,
  LifeBuoy,
  Crown,
  ChevronRight,
  Settings,
  Trophy,
  Gift,
  BookOpen,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { home as journalPath } from '@/lib/studyDay';
import { Button } from '@/components/ui/button';
import { useState, useEffect, useCallback, useRef } from 'react';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { APP_VERSION } from '@/lib/version';
import { getSeasonalTheme, useSiteConfig } from '@/contexts/SiteConfigContext';
import EconLogo from '@/components/EconLogo';
import Ataturk10KasimEmblem from '@/components/Ataturk10KasimEmblem';
import AtaturkPortrait from '@/components/AtaturkPortrait';
import { parseSupportMessage, SUPPORT_MESSAGE_PREFIX } from '@/lib/support';

type LinkItem = {
  label: string;
  icon: typeof Home;
  path: string;
  tourId?: string;
  badge?: number;
  isNew?: boolean;
  isBeta?: boolean;
  tagLabel?: string;
};

function currentPath(path: string, pathname: string) {
  if (path === '/study' && (pathname === journalPath || pathname.startsWith(journalPath + '/'))) return false;
  return pathname === path || pathname.startsWith(path + '/');
}

function TopNavigation({ items, onPro }: { items: LinkItem[]; onPro: () => void }) {
  const { pathname, hash } = useLocation();
  const primary = ['/', '/notes', '/study', journalPath];
  const shortcuts = items.filter((item) => primary.includes(item.path));
  const other = items.filter((item) => !primary.includes(item.path));
  const unread = other.reduce((sum, item) => sum + (item.badge || 0), 0);
  const active =
    other.some((item) => currentPath(item.path, pathname)) ||
    (pathname === '/profile' && hash === '#ayarlar');
  const linkStyle =
    'relative inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-[13px] font-semibold tracking-[-.015em] transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:px-3';
  const selected =
    'bg-primary/10 text-primary after:absolute after:inset-x-3 after:-bottom-3.5 after:h-[3px] after:rounded-t-full after:bg-primary';
  const actionStyle =
    'min-h-10 cursor-pointer gap-3 rounded-xl px-3 text-[13px] font-medium focus:bg-muted focus:text-foreground aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary';
  return (
    <nav aria-label="Ana menü" className="flex shrink-0 items-center gap-0.5 lg:gap-1">
      {shortcuts.map(({ label, path, icon: Icon, tourId }) => (
        <Link
          key={path}
          to={path}
          data-tour={tourId}
          aria-label={label}
          title={label}
          aria-current={currentPath(path, pathname) ? 'page' : undefined}
          className={cn(
            linkStyle,
            currentPath(path, pathname) ? selected : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Icon aria-hidden className={cn('size-[17px] shrink-0', path !== '/' && 'hidden lg:block')} />
          {path === '/' ? (
            <span className="hidden xl:inline">{label}</span>
          ) : path === '/study' ? (
            <>
              <span className="hidden min-[1380px]:inline">Çalışma Stüdyosu</span>
              <span className="min-[1380px]:hidden">Stüdyo</span>
            </>
          ) : path === journalPath ? (
            <span>
              Final<span className="hidden lg:inline"> Merkezi</span>
            </span>
          ) : (
            label
          )}
        </Link>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-tour="sidebar-nav-comms"
            className={cn(
              linkStyle,
              'data-[state=open]:bg-muted',
              active ? selected : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Diğer <ChevronDown aria-hidden className="size-3.5" />
            {unread > 0 && (
              <span className="absolute right-0 top-1 size-2 rounded-full bg-rose-500">
                <span className="sr-only">{unread} okunmamış</span>
              </span>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={12}
          className="z-[72] max-h-[var(--radix-dropdown-menu-content-available-height)] w-64 overflow-y-auto rounded-2xl bg-card p-2 shadow-xl"
        >
          {other.map(({ path, label, icon: Icon, badge, tourId }) => (
            <DropdownMenuItem key={path} asChild className={actionStyle}>
              <Link
                to={path}
                data-tour={tourId}
                aria-current={currentPath(path, pathname) ? 'page' : undefined}
              >
                <Icon className="size-4 text-muted-foreground" />
                {label}
                {!!badge && (
                  <span className="ml-auto rounded-full bg-rose-500 px-1.5 text-[11px] text-white">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className={actionStyle}
            onSelect={() => window.dispatchEvent(new Event('econnotes:play-intro'))}
          >
            <CirclePlay className="size-4" />
            Tanıtım videosu
          </DropdownMenuItem>
          <DropdownMenuItem className={actionStyle} onSelect={onPro}>
            <Crown className="size-4 text-amber-500" />
            EconNotes Pro
          </DropdownMenuItem>
          <DropdownMenuItem className={actionStyle} asChild>
            <Link to="/profile#ayarlar">
              <Settings className="size-4" />
              Ayarlar<span className="ml-auto text-xs text-muted-foreground">{APP_VERSION}</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

const Sidebar = ({ dock, horizontal = false }: { dock: boolean; horizontal?: boolean }) => {
  const { isAdmin, user } = useAuth();
  const { isPageEnabled, config } = useSiteConfig();
  const seasonalTheme = getSeasonalTheme(config.theme.seasonalMode || 'default');
  const isNovember10 = seasonalTheme?.id === 'november10';
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadSupport, setUnreadSupport] = useState(0);
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0);
  const menuRef = useRef<HTMLElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);

  const fetchUnread = useCallback(async () => {
    if (!user) return;
    const [{ data: unreadMsgs }, { data: unreadSupportRows }] = await Promise.all([
      supabase
        .from('messages')
        .select('sender_id')
        .eq('receiver_id', user.id)
        .eq('is_read', false)
        .not('content', 'like', `${SUPPORT_MESSAGE_PREFIX}%`),
      supabase
        .from('messages')
        .select('content')
        .eq('receiver_id', user.id)
        .eq('is_read', false)
        .like('content', `${SUPPORT_MESSAGE_PREFIX}%`),
    ]);
    if (unreadMsgs) {
      const uniqueSenders = new Set(unreadMsgs.map((m) => m.sender_id));
      setUnreadMessages(uniqueSenders.size);
    }
    if (unreadSupportRows) {
      const unreadTicketIds = new Set<string>();
      for (const row of unreadSupportRows as { content: string }[]) {
        const parsed = parseSupportMessage(row.content);
        if (parsed && (parsed.kind === 'ticket' || parsed.kind === 'reply')) {
          unreadTicketIds.add(parsed.ticketId);
        }
      }
      setUnreadSupport(unreadTicketIds.size);
    }
    const { data: announcements } = await supabase.from('announcements').select('id');
    const { data: views } = await supabase
      .from('announcement_views')
      .select('announcement_id')
      .eq('user_id', user.id);
    const viewedIds = new Set((views || []).map((v) => v.announcement_id));
    setUnreadAnnouncements((announcements || []).filter((a) => !viewedIds.has(a.id)).length);
  }, [user]);

  useEffect(() => {
    fetchUnread();
    const interval = setInterval(fetchUnread, 120000);
    window.addEventListener('econnotes:support-read-updated', fetchUnread);
    window.addEventListener('econnotes:announcements-updated', fetchUnread);
    return () => {
      clearInterval(interval);
      window.removeEventListener('econnotes:support-read-updated', fetchUnread);
      window.removeEventListener('econnotes:announcements-updated', fetchUnread);
    };
  }, [fetchUnread]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('sidebar-messages')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `receiver_id=eq.${user.id}` },
        () => fetchUnread(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, fetchUnread]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const handleToggle = () => setOpen((v) => !v);
    const handleClose = () => setOpen(false);
    const handleOpen = () => setOpen(true);

    window.addEventListener('econnotes:toggle-sidebar', handleToggle);
    window.addEventListener('econnotes:close-sidebar', handleClose);
    window.addEventListener('econnotes:open-sidebar', handleOpen);

    return () => {
      window.removeEventListener('econnotes:toggle-sidebar', handleToggle);
      window.removeEventListener('econnotes:close-sidebar', handleClose);
      window.removeEventListener('econnotes:open-sidebar', handleOpen);
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('econnotes:sidebar-state', { detail: { open } }));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!dock) { setOpen(false); return; }
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (document.documentElement.dataset.econnotesTourActive === 'true' ||
          document.querySelector('[role="dialog"][data-state="open"]')) return;
      if (e.key === 'Escape') setOpen(false);
      if (e.key !== 'Tab' || !menuRef.current) return;
      const nodes = menuRef.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (!menuRef.current.contains(document.activeElement) ||
          document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => {
      if (document.documentElement.dataset.econnotesTourActive !== 'true') {
        const active = menuRef.current?.querySelector<HTMLButtonElement>('[aria-current="page"]');
        (active || firstItemRef.current)?.focus();
      }
    }, 120);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
      clearTimeout(t);
    };
  }, [open, dock]);

  const primary: LinkItem[] = [
    { label: 'Ana Sayfa', icon: Home, path: '/', tourId: 'sidebar-nav-home' },
    { label: 'Notlar', icon: FileText, path: '/notes', tourId: 'sidebar-nav-notes' },
    { label: 'Duyurular', icon: Megaphone, path: '/announcements', tourId: 'sidebar-nav-announcements', badge: unreadAnnouncements },
    { label: 'Mesajlar', icon: MessageSquare, path: '/messages', tourId: 'sidebar-nav-messages', badge: unreadMessages },
  ];

  const tools: LinkItem[] = [
    { label: 'Çalışma Stüdyosu', icon: GraduationCap, path: '/study', tourId: 'sidebar-nav-study', isNew: true },
    { label: 'Final Merkezi', icon: CalendarDays, path: journalPath },
    { label: 'KPSS Merkezi', icon: Target, path: '/kpss', tagLabel: 'EconKPSS' },
    { label: 'Canlı Ders', icon: Video, path: '/live-class' },
    { label: 'Akademik Asistan', icon: Bot, path: '/assistant' },
  ];

  const account: LinkItem[] = [
    { label: 'Puan Geçmişim', icon: Sparkles, path: '/points', tourId: 'sidebar-nav-points', isNew: true },
    { label: 'Destek Merkezi', icon: LifeBuoy, path: '/support', tourId: 'sidebar-nav-support', isBeta: true, badge: unreadSupport },
  ];

  const visible = (items: LinkItem[]) => items.filter((l) => isAdmin || isPageEnabled(l.path === journalPath ? '/study' : l.path));

  const renderItem = (link: LinkItem, isFirst = false) => {
    const Icon = link.icon;
    const active = currentPath(link.path, location.pathname);

    return (
      <button
        key={link.path}
        ref={isFirst ? firstItemRef : undefined}
        type="button"
        data-tour={link.tourId}
        onClick={() => { setOpen(false); navigate(link.path); }}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'econ-menu-link group relative flex h-10 w-full items-center gap-2.5 rounded-full px-3 text-[13px] select-none transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
          active
            ? isNovember10
              ? 'bg-zinc-900 text-white font-semibold shadow-sm dark:bg-zinc-100 dark:text-zinc-950'
              : 'bg-gradient-to-r from-[#174ec4] via-[#1f62e8] to-[#3b82f6] text-white font-semibold shadow-[0_8px_18px_-6px_rgba(29,99,237,0.5)]'
            : 'bg-transparent text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100/85 hover:text-slate-950 dark:hover:bg-slate-800/70 dark:hover:text-white',
        )}
      >
        <Icon
          className={cn(
            'h-[17px] w-[17px] shrink-0 transition-colors duration-150',
            active
              ? isNovember10
                ? 'text-white dark:text-zinc-950'
                : 'text-white'
              : 'text-slate-500 dark:text-slate-400 group-hover:text-primary dark:group-hover:text-blue-400',
          )}
          strokeWidth={active ? 2.15 : 1.85}
        />

        <span className="flex-1 truncate text-left leading-none tracking-[-0.01em]">{link.label}</span>

        {link.isNew && (
          <span
            className={cn(
              'inline-flex h-[18px] shrink-0 items-center justify-center rounded-full px-1.5 text-[9.5px] font-semibold leading-none',
              active
                ? 'bg-white/20 text-white'
                : 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
            )}
          >
            Yeni
          </span>
        )}
        {link.tagLabel && (
          <span
            className={cn(
              'inline-flex h-[18px] shrink-0 items-center justify-center rounded-full px-1.5 text-[9.5px] font-semibold leading-none',
              active
                ? 'bg-white/20 text-white'
                : 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
            )}
          >
            {link.tagLabel}
          </span>
        )}
        {link.isBeta && (
          <span
            className={cn(
              'inline-flex h-[18px] shrink-0 items-center justify-center rounded-full px-1.5 text-[9.5px] font-semibold leading-none',
              active
                ? 'bg-white/20 text-white'
                : 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
            )}
          >
            Beta
          </span>
        )}
        {link.badge && link.badge > 0 ? (
          <span
            className={cn(
              'inline-flex h-[18px] min-w-[19px] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold leading-none',
              active ? 'bg-white text-blue-700' : 'bg-rose-500 text-white',
            )}
          >
            {link.badge > 99 ? '99+' : link.badge}
          </span>
        ) : null}
        <ChevronRight aria-hidden="true" className="econ-next size-[18px] shrink-0 md:hidden" strokeWidth={1.7}/>
      </button>
    );
  };

  const Section = ({
    title,
    items,
    showHeading = true,
    isFirstSection = false,
  }: {
    title: string;
    items: LinkItem[];
    showHeading?: boolean;
    isFirstSection?: boolean;
  }) => {
    if (items.length === 0) return null;
    return (
      <div
        className={cn(
          'econ-menu-group flex flex-col gap-1',
          !isFirstSection && 'mt-3.5 border-t border-slate-200/70 dark:border-slate-800/75 pt-3.5',
        )}
      >
        {showHeading && (
          <div className="econ-menu-label px-3 pb-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
            {title}
          </div>
        )}
        <div className="flex flex-col gap-1">
          {isFirstSection ? (
            <>
              {items
                .filter((l) => l.path !== '/announcements' && l.path !== '/messages')
                .map((l, i) => renderItem(l, i === 0))}
              {items.some((l) => l.path === '/announcements' || l.path === '/messages') && (
                <div data-tour="sidebar-nav-comms" className="flex flex-col gap-1">
                  {items
                    .filter((l) => l.path === '/announcements' || l.path === '/messages')
                    .map((l) => renderItem(l, false))}
                </div>
              )}
            </>
          ) : (
            items.map((l, i) => renderItem(l, isFirstSection && i === 0))
          )}
        </div>
      </div>
    );
  };

  const isSettingsActive = location.pathname === '/profile' && location.hash === '#ayarlar';

  return (
    <>
      {horizontal ? (
        <TopNavigation items={visible([...primary, ...tools, ...account])} onPro={() => setProModalOpen(true)} />
      ) : <>
      {/* Mobile Backdrop — sits cleanly above bottom nav so drawer is completely independent */}
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={cn(
          'fixed inset-0 z-[65] bg-slate-950/20 transition-opacity duration-200 motion-reduce:transition-none',
          dock && open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        )}
      />

      <aside
        id="mobile-sidebar"
        ref={menuRef}
        data-open={open}
        aria-hidden={dock && !open}
        role="navigation"
        aria-label="Ana menü"
        className={cn(
          'econ-glass-menu fixed inset-y-0 left-0 z-[70] flex h-[100dvh] w-[286px] max-w-[85vw] flex-col overflow-hidden rounded-r-[28px] border-r border-slate-200/85 dark:border-slate-800/90 bg-white dark:bg-[#091224] text-foreground',
          'shadow-[12px_0_40px_rgba(2,8,24,0.35)] transition-transform duration-300 motion-reduce:transition-none',
          !dock && 'md:z-40 md:inset-y-2.5 md:left-2.5 md:h-[calc(100dvh-1.25rem)] md:w-[16rem] md:max-w-none md:rounded-[24px] md:border md:shadow-[0_10px_30px_-10px_rgba(15,23,42,0.08)] dark:md:shadow-[0_12px_36px_-10px_rgba(0,6,20,0.55)]',
          open || !dock ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none',
        )}
        style={{
          paddingTop: 'calc(env(safe-area-inset-top, 0px) + var(--ios-pwa-top-buffer, 0px))',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          paddingLeft: 'env(safe-area-inset-left, 0px)',
        }}
      >
        <WinterSnow placement="menu" />
        <WinterGarland menu />
        {/* Top Centered Logo Header + Mobile Close Button */}
        <div className="econ-menu-head relative flex h-[70px] sm:h-[74px] shrink-0 items-center justify-center border-b border-slate-200/65 dark:border-slate-800/75 px-12 md:px-5">
          <button
            type="button"
            onClick={() => { setOpen(false); navigate('/'); }}
            className="flex items-center justify-center gap-2 rounded-full py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <EconLogo className="h-[24px] w-auto sm:h-[26px]" />
            {isNovember10 && (
              <span className="inline-flex items-center gap-1 border-l border-border/80 pl-2">
                <AtaturkPortrait className="h-6 w-auto" />
                <Ataturk10KasimEmblem className="h-5 w-5" />
              </span>
            )}
          </button>

          <button type="button" className="econ-intro-link md:hidden" aria-label="Tanıtım videosunu izle"
            onClick={() => {
              setOpen(false);
              window.dispatchEvent(new Event('econnotes:play-intro'));
            }}>
            <CirclePlay className="size-5" strokeWidth={1.8}/>Tanıtım
          </button>
          <button
            type="button"
            aria-label="Menüyü kapat"
            hidden={!dock}
            onClick={() => setOpen(false)}
            className={cn('absolute right-3.5 top-1/2 -translate-y-1/2 size-11 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white', dock ? 'flex' : 'hidden')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Navigation Sections */}
        <div className="econ-menu-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-5 pb-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <nav className="flex flex-col" aria-label="Bölümler">
            <Section title="Panel" items={visible(primary)} showHeading={false} isFirstSection />
            <Section title="Araçlar" items={visible(tools)} />
            <Section title="Hesap" items={visible(account)} />
            <span className="mt-4 px-3 text-xs text-muted-foreground md:hidden">{APP_VERSION}</span>
          </nav>
        </div>

        {/* Bottom Dock: EconNotes Pro + Ayarlar / Versiyon */}
        <div className="econ-menu-foot shrink-0 space-y-2.5 border-t border-slate-200/65 dark:border-slate-800/75 px-3 pt-3 pb-3.5">
          <button type="button" className="hidden min-h-10 w-full items-center gap-2.5 rounded-full px-4 text-sm font-semibold text-primary hover:bg-muted md:flex" aria-label="Tanıtım videosunu izle"
            onClick={() => {
              setOpen(false);
              window.dispatchEvent(new Event('econnotes:play-intro'));
            }}>
            <CirclePlay className="size-5" strokeWidth={1.8}/>Tanıtım videosu
          </button>
          {/* EconNotes Pro Pill (clean, zero nested translucent circles) */}
          <button
            type="button"
            onClick={() => setProModalOpen(true)}
            className={cn(
              'group flex w-full items-center gap-2.5 rounded-full px-4 py-2.5 text-left text-white transition-all duration-200 hover:brightness-105 active:scale-[0.98]',
              isNovember10
                ? 'bg-zinc-900 dark:bg-zinc-800 shadow-sm'
                : 'bg-gradient-to-r from-[#0a2152] via-[#134296] to-[#1e60d5] shadow-[0_10px_24px_-8px_rgba(19,66,150,0.6)]',
            )}
          >
            <Crown className="h-[18px] w-[18px] shrink-0 text-amber-300" strokeWidth={2} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-bold leading-tight">EconNotes Pro</span>
              <span className="block truncate text-[10.5px] text-blue-100/85 leading-tight mt-0.5">
                Daha fazlasını keşfet!
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-blue-100/85 transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>

          {/* Footer Settings + Version (clean flat pill without outer box clutter) */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/profile#ayarlar');
              }}
              aria-current={isSettingsActive ? 'page' : undefined}
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-full px-3 text-xs font-medium transition-colors',
                isSettingsActive
                  ? isNovember10
                    ? 'bg-zinc-900 text-white font-semibold dark:bg-zinc-100 dark:text-zinc-950'
                    : 'bg-primary text-white font-semibold shadow-sm'
                  : 'bg-transparent text-slate-600 hover:bg-slate-100/85 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white',
              )}
            >
              <Settings className="h-3.5 w-3.5 shrink-0" strokeWidth={1.85} />
              <span>Ayarlar</span>
            </button>
            <span className="font-mono text-[11px] font-medium text-slate-400 dark:text-slate-500 pr-2">
              {APP_VERSION}
            </span>
          </div>
        </div>
      </aside>
      </>}

      {/* EconNotes Pro / Avantajlar Modal */}
      <Dialog open={proModalOpen} onOpenChange={setProModalOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md rounded-3xl border-border/80 bg-card p-6">
          <DialogHeader className="space-y-2 text-left">
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Crown className="h-3.5 w-3.5 text-amber-500" />
              <span>EconNotes Pro Avantajları</span>
            </div>
            <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
              Sınırsız Not Erişimi & Ödüller
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
              EconNotes tamamen öğrenci dostudur. Aktif katılımınla sınırsız not erişimi ve ekstra XP avantajları kazanabilirsin:
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 py-2">
            <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/40 p-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Trophy className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-xs">
                <p className="font-semibold text-foreground">Günlük Bilgi Yarışması (15/15)</p>
                <p className="mt-0.5 text-muted-foreground">
                  Tüm soruları doğru bil, 375 XP ve 2 saatlik sınırsız not erişimi kazan.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/40 p-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Gift className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-xs">
                <p className="font-semibold text-foreground">Pazartesi Şans Çarkı & Doğum Günü</p>
                <p className="mt-0.5 text-muted-foreground">
                  24 saatlik sınırsız not indirme, bonus indirme hakları ve yüksek XP ödülleri.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/40 p-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <BookOpen className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-xs">
                <p className="font-semibold text-foreground">Ders Notu Paylaşımı</p>
                <p className="mt-0.5 text-muted-foreground">
                  Onaylanan her ders notu paylaşımında indirme kotan kalıcı olarak artar.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setProModalOpen(false);
                navigate('/points');
              }}
              className="w-full rounded-full sm:w-auto"
            >
              Puan Geçmişim
            </Button>
            <Button
              type="button"
              onClick={() => {
                setProModalOpen(false);
                navigate('/gunluk-yarisma');
              }}
              className="w-full flex-1 rounded-full bg-gradient-to-r from-[#1b5ce5] to-[#2b73f5] text-white hover:brightness-105"
            >
              Yarışmaya Katıl
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default Sidebar;
