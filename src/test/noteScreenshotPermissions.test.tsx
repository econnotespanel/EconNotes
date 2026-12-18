import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ScreenshotProtection from '@/components/ScreenshotProtection';
import NotePreviewViewer from '@/components/NotePreviewViewer';

const auth = vi.hoisted(() => ({
  user: { id: 'viewer' } as { id: string } | null,
  profile: { user_id: 'viewer' },
  loading: false,
  isAdmin: false,
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {} }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const clipboard = { writeText: vi.fn(), write: vi.fn() };
const preview = () => (
  <ScreenshotProtection isPreviewOpen>
    <NotePreviewViewer previewUrl="/sample.png" previewType="image/png"
      watermarkIdentity={{ userId: 'viewer', displayLabel: 'Örnek', accountCode: 'A1', timestampLabel: '12.00', verifiedByServer: true }} />
  </ScreenshotProtection>
);
const shield = () => screen.queryByRole('alertdialog');
const hold = () => screen.queryByText('Notu Görüntülemek İçin Basılı Tutun');
const image = () => screen.getByAltText('Not sayfası 1');

beforeEach(() => {
  Object.assign(auth, { user: { id: 'viewer' }, profile: { user_id: 'viewer' }, loading: false, isAdmin: false });
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('Ekran görüntüsü izinleri', () => {
  it('leaves administrator captures and the clipboard alone, including mobile gestures', () => {
    auth.isAdmin = true;
    render(preview());
    expect(hold()).toBeNull();
    expect(screen.queryByText('Canlı SS Koruması')).toBeNull();
    expect(image().closest('.invisible')).toBeNull();
    expect(document.querySelector('[data-econnotes-dynamic-watermark]')).toBeInTheDocument();
    for (const shortcut of [
      { key: 'PrintScreen' }, { key: 's', metaKey: true, shiftKey: true },
      { key: '4', metaKey: true, shiftKey: true }, { key: 'S', ctrlKey: true, shiftKey: true },
    ]) {
      expect(fireEvent.keyDown(window, shortcut)).toBe(true);
      expect(fireEvent.keyUp(window, shortcut)).toBe(true);
    }
    fireEvent.blur(window);
    fireEvent(window, new Event('pagehide'));
    fireEvent(document, new Event('enterpictureinpicture'));
    fireEvent.touchStart(image(), { touches: [{}, {}, {}] });
    fireEvent.touchCancel(image());
    act(() => vi.advanceTimersByTime(2500));
    expect(shield()).toBeNull();
    expect(document.body).not.toHaveClass('econnotes-ss-shield-active');
    expect(image().closest('.invisible')).toBeNull();
    expect(clipboard.writeText).not.toHaveBeenCalled();
    expect(clipboard.write).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(window, { key: 'p', ctrlKey: true })).toBe(false);
    expect(fireEvent.keyDown(window, { key: 's', metaKey: true })).toBe(false);
    expect(fireEvent.copy(image())).toBe(false);
  });

  it('keeps hold-to-view, keyboard, blur and multi-touch safeguards for students', () => {
    render(preview());
    expect(hold()).toBeInTheDocument();
    fireEvent.mouseDown(image(), { button: 0 });
    expect(hold()).toBeNull();
    fireEvent.mouseUp(image());
    expect(hold()).toBeInTheDocument();
    expect(fireEvent.keyDown(window, { key: 'PrintScreen' })).toBe(false);
    expect(shield()).toBeInTheDocument();
    expect(clipboard.writeText).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Anladım, Notlara Dön'));
    fireEvent.touchStart(document, { touches: [{}, {}, {}] });
    expect(shield()).toBeInTheDocument();
    fireEvent.click(screen.getByText('Anladım, Notlara Dön'));
    fireEvent.blur(window);
    expect(shield()).toBeInTheDocument();
  });

  it('clears the previous shield and pending clipboard writes when roles change', () => {
    const view = render(preview());
    fireEvent.keyUp(window, { key: 'PrintScreen' });
    expect(document.body).toHaveClass('econnotes-ss-shield-active');
    auth.isAdmin = true;
    view.rerender(preview());
    clipboard.writeText.mockClear();
    act(() => vi.advanceTimersByTime(1000));
    expect(document.body).not.toHaveClass('econnotes-ss-shield-active');
    expect(shield()).toBeNull();
    expect(hold()).toBeNull();
    expect(clipboard.writeText).not.toHaveBeenCalled();
    auth.isAdmin = false;
    view.rerender(preview());
    expect(hold()).toBeInTheDocument();
    expect(fireEvent.keyDown(window, { key: 'PrintScreen' })).toBe(false);
    expect(shield()).toBeInTheDocument();
  });

  it('protects the notes list before the role resolves and across account changes', () => {
    auth.isAdmin = true;
    const list = () => <ScreenshotProtection>Notlar</ScreenshotProtection>;
    const view = render(list());
    expect(fireEvent.keyDown(window, { key: 'PrintScreen' })).toBe(true);
    for (const update of [{ loading: true }, { loading: false, user: { id: 'other' } }, { user: null }]) {
      Object.assign(auth, update);
      view.rerender(list());
      expect(fireEvent.keyDown(window, { key: 'PrintScreen' })).toBe(false);
    }
  });
});
