import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MobileIntro from '@/components/onboarding/MobileIntro';
import { CUE_SECONDS, formatIntroTime, INTRO_DURATION, introChapters } from '@/components/onboarding/introChapters';
import { CourseFolder, DocumentCover } from '@/components/notes/CourseFolder';

const session = vi.hoisted(() => ({ id: 'anna', mobile: true, tour: false, approved: true }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({
  user: session.id ? { id: session.id } : null, isAdmin: false, isApproved: session.approved, loading: false,
}) }));
vi.mock('@/contexts/OnboardingContext', () => ({ useOnboarding: () => ({ isTourOpen: session.tour }) }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => session.mobile }));

let sequence = 0;
beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(session, { id: 'student-' + sequence++, mobile: true, tour: false, approved: true });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
});

const mount = (path = '/', splash = false) => render(
  <MemoryRouter initialEntries={[path]}><MobileIntro splash={splash}/></MemoryRouter>,
);
const tick = () => act(() => { vi.advanceTimersByTime(1600); });
const replay = () => act(() => { window.dispatchEvent(new Event('econnotes:play-intro')); });
const dialog = () => screen.queryByRole('dialog');

describe('Sesli tanıtım', () => {
  it('offers the narrated film on desktop even after the old mobile guide was seen', () => {
    session.mobile = false;
    localStorage.setItem('econnotes_mobile_intro_1_' + session.id, '1');
    localStorage.setItem('econnotes_intro_2_' + session.id, '1');
    mount();
    tick();
    fireEvent.click(screen.getByText('Tanıtımı izle'));
    expect(document.querySelector('video')?.muted).toBe(false);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
  });

  it('does not launch for guests or during the guided tour or splash', () => {
    for (const state of [{ tour: true }, { approved: false }, { id: '' }]) {
      const previous = { ...session };
      Object.assign(session, state);
      const instance = mount();
      tick();
      replay();
      expect(dialog()).toBeNull();
      instance.unmount();
      Object.assign(session, previous);
    }
    mount('/', true);
    tick();
    expect(dialog()).toBeNull();
  });

  it('waits for higher priority dialogs, keeps video unloaded and records dismissal per account', () => {
    const blocker = document.createElement('div');
    blocker.setAttribute('role', 'alertdialog');
    document.body.appendChild(blocker);
    const instance = mount('/welcome');
    tick();
    expect(dialog()).toBeNull();
    blocker.remove();
    tick();
    expect(dialog()).toBeInTheDocument();
    expect(document.querySelector('video')).not.toHaveAttribute('src');
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Şimdilik geç'));
    tick();
    expect(dialog()).toBeNull();
    instance.unmount();
    const home = mount();
    tick();
    expect(dialog()).toBeNull();
    home.unmount();
    session.id += '-second';
    mount();
    tick();
    expect(dialog()).toBeInTheDocument();
  });

  it('reopens from the menu, plays inline, seeks by chapter and exposes text on playback failure', () => {
    mount('/notes');
    tick();
    expect(dialog()).toBeNull();
    replay();
    fireEvent.click(screen.getByText('Tanıtımı izle'));
    const movie = document.querySelector('video')!;
    expect(movie).toHaveAttribute('playsinline');
    expect(movie).toHaveAttribute('src', '/econnotes-intro-v1.mp4?v=5');
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    expect(introChapters.length).toBe(14);
    expect(formatIntroTime(INTRO_DURATION)).toBe('2:20');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '9' } });
    expect(movie.currentTime).toBe(9 * 2 * CUE_SECONDS);
    fireEvent.error(movie);
    expect(screen.getByText('Metin rehberi')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Yeniden dene'));
    fireEvent.ended(movie);
    fireEvent.click(screen.getByText('Tamamla'));
    expect(dialog()).toBeNull();
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    replay();
    expect(dialog()).toBeInTheDocument();
  });

  it('can skip and replay when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('blocked'); });
    const first = mount();
    tick();
    fireEvent.click(screen.getByText('Şimdilik geç'));
    first.unmount();
    mount();
    tick();
    expect(dialog()).toBeNull();
    replay();
    expect(dialog()).toBeInTheDocument();
  });
});

describe('Ders klasörleri ve notlar', () => {
  it('keeps full names, accessible counts and stable course colours when the list is filtered', () => {
    const law = 'Borçlar Hukuku Genel Hükümler';
    const open = vi.fn();
    const first = <CourseFolder course={law} count={127} terms={['Güz', 'Bahar', 'Güz']} onOpen={open}/>;
    const second = <CourseFolder course="Mikro İktisat" count={1} terms={['Güz']} onOpen={open}/>;
    const view = render(<>{first}{second}</>);
    const button = screen.getByRole('button', { name: /Borçlar Hukuku Genel Hükümler 127 not 2 dönem/ });
    const hue = button.style.getPropertyValue('--cover-hue');
    expect(hue).not.toBe('');
    expect(screen.getByRole('button', { name: /Mikro İktisat/ }).style.getPropertyValue('--cover-hue')).not.toBe(hue);
    view.rerender(first);
    const filtered = screen.getByRole('button');
    expect(filtered.style.getPropertyValue('--cover-hue')).toBe(hue);
    fireEvent.click(filtered);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('matches a subject, displays its ordinal and does not invent a single grade or term', () => {
    render(<CourseFolder course="İktisat Tarihi" count={3} ordinal={4} grades={[2, 3, 2]} terms={['Güz','Bahar']} onOpen={vi.fn()}/>);
    for (const label of ['04', '📜', '2, 3. Sınıf · 2 dönem', '3 ders notu', 'Aç']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('keeps preview activation independent from the folder action', () => {
    const open = vi.fn();
    render(<DocumentCover course="İstatistik" title="Olasılık dağılımları" file="Konu 2.pdf" slides={false} onOpen={open}/>);
    fireEvent.click(screen.getByRole('button', { name: 'Olasılık dağılımları' }));
    expect(open).toHaveBeenCalledTimes(1);
  });
});
