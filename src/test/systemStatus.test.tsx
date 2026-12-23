import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SystemGate from '@/components/SystemGate';

const mockUseAuth = vi.fn();
const mockUseSystemStatus = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/hooks/useSystemStatus', () => ({
  useSystemStatus: () => mockUseSystemStatus(),
}));

describe('SystemGate & Maintenance Recognition', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders children when system is open', () => {
    mockUseAuth.mockReturnValue({ isAdmin: false, loading: false });
    mockUseSystemStatus.mockReturnValue({
      systemOpen: true,
      closureTitle: null,
      closureMessage: null,
      closureMode: 'maintenance',
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <SystemGate>
          <div>Öğrenci Paneli Açık</div>
        </SystemGate>
      </MemoryRouter>
    );

    expect(screen.getByText('Öğrenci Paneli Açık')).toBeInTheDocument();
  });

  it('shields visitors with MaintenanceScreen when system is closed (maintenance mode recognized)', () => {
    mockUseAuth.mockReturnValue({ isAdmin: false, loading: false });
    mockUseSystemStatus.mockReturnValue({
      systemOpen: false,
      closureTitle: 'Altyapı Yenileme Çalışması',
      closureMessage: 'Sınav öncesi sunucularımız bakıma alınmıştır.',
      closureMode: 'maintenance',
    });

    render(
      <MemoryRouter initialEntries={['/notes']}>
        <SystemGate>
          <div>Öğrenci Notları</div>
        </SystemGate>
      </MemoryRouter>
    );

    expect(screen.queryByText('Öğrenci Notları')).not.toBeInTheDocument();
    expect(screen.getByText('Altyapı Yenileme Çalışması')).toBeInTheDocument();
    expect(screen.getAllByText('Sınav öncesi sunucularımız bakıma alınmıştır.').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Yönetici Girişi')).toBeInTheDocument();
  });

  it('allows administrators full access even when system is in maintenance mode', () => {
    mockUseAuth.mockReturnValue({ isAdmin: true, loading: false });
    mockUseSystemStatus.mockReturnValue({
      systemOpen: false,
      closureTitle: 'Sistem Kapalı',
      closureMessage: 'Bakım devam ediyor',
      closureMode: 'maintenance',
    });

    render(
      <MemoryRouter initialEntries={['/notes']}>
        <SystemGate>
          <div>Öğrenci Notları (Yönetici İncelemesi)</div>
        </SystemGate>
      </MemoryRouter>
    );

    expect(screen.getByText('Öğrenci Notları (Yönetici İncelemesi)')).toBeInTheDocument();
  });

  it('allows access to /login during maintenance so administrators can sign in', () => {
    mockUseAuth.mockReturnValue({ isAdmin: false, loading: false });
    mockUseSystemStatus.mockReturnValue({
      systemOpen: false,
      closureTitle: 'Sistem Kapalı',
      closureMessage: 'Bakım devam ediyor',
      closureMode: 'maintenance',
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <SystemGate>
          <div>Giriş Yap Sayfası</div>
        </SystemGate>
      </MemoryRouter>
    );

    expect(screen.getByText('Giriş Yap Sayfası')).toBeInTheDocument();
  });

  it('renders FatalErrorScreen when closureMode is fatal_error and system is closed', () => {
    mockUseAuth.mockReturnValue({ isAdmin: false, loading: false });
    mockUseSystemStatus.mockReturnValue({
      systemOpen: false,
      closureTitle: 'Sunucu Arızası',
      closureMessage: 'Teknik aksaklık yaşanmaktadır.',
      closureMode: 'fatal_error',
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <SystemGate>
          <div>Anasayfa İçeriği</div>
        </SystemGate>
      </MemoryRouter>
    );

    expect(screen.queryByText('Anasayfa İçeriği')).not.toBeInTheDocument();
    expect(screen.getByText('CRITICAL SERVICE INTERRUPTION')).toBeInTheDocument();
    expect(screen.getByText('500')).toBeInTheDocument();
    expect(screen.getByText('Sunucu Arızası')).toBeInTheDocument();
  });

  it.each(['/', '/study', '/notes', '/register', '/messages'])('shows the 26.12 release on %s and restores the requested page on reopening', (path) => {
    mockUseAuth.mockReturnValue({ isAdmin: false, loading: false });
    const closed = { systemOpen: false, closureMode: 'announcement', closureTitle: '26.12 · Büyük güncelleme', closureMessage: 'Kısa bir ara.' };
    mockUseSystemStatus.mockReturnValue(closed);
    const renderPage = () => (
      <MemoryRouter initialEntries={[path]}>
        <SystemGate><div>Asıl sayfa</div></SystemGate>
      </MemoryRouter>
    );
    const { rerender } = render(renderPage());
    expect(screen.queryByText('Asıl sayfa')).not.toBeInTheDocument();
    expect(screen.getByAltText('26.12')).toBeInTheDocument();
    expect(screen.getByAltText('EconNotes')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Büyük güncelleme çok yakında/ })).toBeInTheDocument();
    expect(screen.getByText('Kısa bir ara.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Yönetici girişi' })).toHaveAttribute('href', '/login');
    mockUseSystemStatus.mockReturnValue({ ...closed, systemOpen: true });
    rerender(renderPage());
    expect(screen.getByText('Asıl sayfa')).toBeInTheDocument();
    expect(screen.queryByAltText('26.12')).not.toBeInTheDocument();
  });

  it.each(['/login', '/admin', '/forgot-password', '/reset-password'])('preserves the authentication route %s', (path) => {
    mockUseAuth.mockReturnValue({ isAdmin: false, loading: false });
    mockUseSystemStatus.mockReturnValue({ systemOpen: false, closureMode: 'announcement', closureTitle: '26.12' });
    render(<MemoryRouter initialEntries={[path]}><SystemGate>Giriş ekranı</SystemGate></MemoryRouter>);
    expect(screen.getByText('Giriş ekranı')).toBeInTheDocument();
  });

  it('keeps the page available to administrators during 26.12', () => {
    mockUseAuth.mockReturnValue({ isAdmin: true, loading: false });
    mockUseSystemStatus.mockReturnValue({ systemOpen: false, closureMode: 'announcement', closureTitle: '26.12' });
    render(<MemoryRouter initialEntries={['/study']}><SystemGate>Dersler</SystemGate></MemoryRouter>);
    expect(screen.getByText('Dersler')).toBeInTheDocument();
  });

  it('waits for the initial read without exposing the page', () => {
    mockUseAuth.mockReturnValue({ isAdmin: false, loading: false });
    mockUseSystemStatus.mockReturnValue({ systemOpen: null, backendReachable: true });
    render(<MemoryRouter><SystemGate>Asıl sayfa</SystemGate></MemoryRouter>);
    expect(screen.queryByText('Asıl sayfa')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});
