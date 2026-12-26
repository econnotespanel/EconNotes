import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Sidebar from '@/components/Sidebar';

const enabled = vi.hoisted(() => vi.fn((_path: string) => true));
vi.mock('@/contexts/SiteConfigContext', () => ({
  useSiteConfig: () => ({ config: { theme: {} }, isPageEnabled: enabled }),
  getSeasonalTheme: () => null,
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: false, user: null }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

afterEach(() => {
  cleanup();
  enabled.mockReset().mockReturnValue(true);
});

function setup(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar horizontal dock={false} />
    </MemoryRouter>,
  );
}

describe('Desktop top navigation', () => {
  it('marks only the active section and switches back to the studio', () => {
    setup('/study/gunluk?bolum=hatalar');
    expect(screen.getByRole('link', { name: 'Final Merkezi' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link', { current: 'page' })).toHaveLength(1);
    const studio = screen.getByRole('link', { name: 'Çalışma Stüdyosu' });
    fireEvent.click(studio);
    expect(studio).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link', { current: 'page' })).toHaveLength(1);
  });

  it('respects page visibility and keeps messages separate from support', async () => {
    enabled.mockImplementation((path) => !['/study', '/kpss'].includes(path));
    setup('/notes/1');
    expect(screen.getByRole('link', { name: 'Notlar' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Final Merkezi' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Çalışma Stüdyosu' })).toBeNull();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Diğer' }), { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: 'Mesajlar' })).toHaveAttribute('href', '/messages');
    expect(screen.getByRole('menuitem', { name: 'Destek Merkezi' })).toHaveAttribute('href', '/support');
    expect(screen.queryByRole('menuitem', { name: 'KPSS Merkezi' })).toBeNull();
  });
});
