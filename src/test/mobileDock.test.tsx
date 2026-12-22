import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MobileBottomNav from '@/components/MobileBottomNav';
import { useDockNavigation } from '@/hooks/useDockNavigation';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Route() {
  const { pathname } = useLocation();
  return <><output>{pathname}</output><MobileBottomNav key={pathname} /></>;
}

function setup(path = '/') {
  render(<MemoryRouter initialEntries={[path]}><Route /></MemoryRouter>);
  const home = screen.getByRole('button', { name: 'Ana Sayfa' });
  vi.spyOn(home.parentElement!, 'getBoundingClientRect').mockReturnValue({
    left: 20, width: 350, right: 370, top: 600, bottom: 654, height: 54,
  } as DOMRect);
  return (type: string, clientX: number, clientY = 625) => {
    const event = new MouseEvent(type, { bubbles: true, clientX, clientY, button: 0 });
    fireEvent(home, Object.assign(event, { pointerId: 1, isPrimary: true }));
  };
}

describe('Mobile bottom navigation', () => {
  it('keeps the active section on nested routes and supports keyboard clicks', () => {
    setup('/notes/42');
    expect(screen.getByRole('button', { name: 'Notlar' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'Stüdyo' }), { detail: 0 });
    expect(screen.getByRole('status')).toHaveTextContent('/study');
  });

  it('previews the drag and navigates only on release, even across a Layout remount', () => {
    const point = setup();
    point('pointerdown', 55);
    point('pointermove', 256);
    const messages = screen.getByRole('button', { name: 'Mesajlar' });
    expect(messages).toHaveAttribute('data-highlight', 'true');
    expect(messages).not.toHaveAttribute('aria-current');
    point('pointerup', 256);
    expect(screen.getByRole('status')).toHaveTextContent('/messages');
    expect(screen.getByRole('button', { name: 'Mesajlar' })).toHaveAttribute('aria-current', 'page');
  });

  it('ignores cancelled, vertical and out-of-bounds gestures including a follow-up click', () => {
    const point = setup('/study');
    point('pointerdown', 55);
    point('pointermove', 256);
    point('pointercancel', 256);
    point('pointerdown', 55);
    point('pointermove', 57, 590);
    point('pointerup', 57, 590);
    fireEvent.click(screen.getByRole('button', { name: 'Ana Sayfa' }), { detail: 1 });
    point('pointerdown', 55);
    point('pointermove', 256);
    point('pointerup', 256, 470);
    expect(screen.getByRole('status')).toHaveTextContent('/study');
    expect(screen.getByRole('button', { name: 'Stüdyo' })).toHaveAttribute('data-highlight', 'true');
  });

  it('restores the menu button when the drawer closes', () => {
    setup();
    const state = (open: boolean) => act(() => {
      window.dispatchEvent(new CustomEvent('econnotes:sidebar-state', { detail: { open } }));
    });
    const menu = screen.getByRole('button', { name: 'Menü' });
    const toggle = vi.fn();
    window.addEventListener('econnotes:toggle-sidebar', toggle, { once: true });
    fireEvent.click(menu);
    expect(toggle).toHaveBeenCalledOnce();
    state(true);
    expect(menu.tabIndex).toBe(-1);
    state(false);
    expect(menu).toHaveFocus();
  });

  it('distinguishes a wide iPad in desktop mode from a Mac and follows resizing', () => {
    vi.stubGlobal('innerWidth', 1366);
    vi.stubGlobal('navigator', { platform: 'MacIntel', userAgent: 'Macintosh', maxTouchPoints: 0 });
    const { result } = renderHook(useDockNavigation);
    expect(result.current).toBe(false);
    vi.stubGlobal('innerWidth', 390);
    fireEvent(window, new Event('resize'));
    expect(result.current).toBe(true);
    vi.stubGlobal('navigator', { platform: 'MacIntel', userAgent: 'Macintosh', maxTouchPoints: 5 });
    vi.stubGlobal('innerWidth', 1366);
    fireEvent(window, new Event('resize'));
    expect(result.current).toBe(true);
  });
});
