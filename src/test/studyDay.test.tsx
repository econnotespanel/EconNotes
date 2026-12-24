import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  addDays,
  emptyJournal,
  makePlan,
  nextStudy,
  noteLink,
  readJournal,
  record,
  storageKey,
  studyDay,
  tasksFor,
  week,
  type Source,
} from '@/lib/studyDay';
import { cardKey, cardsFromText, chooseCards, saveGrade } from '@/lib/dailyRecall';
import { loadDailySource } from '@/lib/dailySource';
import TodayPanel from '@/components/study/TodayPanel';
import StudyDayPage from '@/pages/StudyDay';

const note = {
  id: 'n1',
  title: 'Fiyat endeksi',
  course: 'Para Teorisi',
  status: 'approved',
  file_url: 'test.pdf',
};
const source: Source = { kind: 'note', id: note.id, title: note.title, course: note.course };
const day = '2026-12-23';
const text = [
  '--- Sayfa 2 ---',
  'Enflasyon genel fiyat düzeyindeki sürekli artışı ifade eder.',
  'Deflasyon mal ve hizmetlerin genel fiyat düzeyinin azalmasıdır.',
  'Fiyat endeksi bir mal sepetinin ortalama fiyatındaki değişimi ölçer.',
  'Paranın satın alma gücü, enflasyon yükseldiğinde azalabilir.',
].join('\n');
const banks = cardsFromText(note.title, text);
const mocks = vi.hoisted(() => ({ preview: vi.fn(), extract: vi.fn(), one: vi.fn(), list: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        abortSignal: () => ({ maybeSingle: mocks.one, ...mocks.list() }),
      };
      return query;
    },
  },
}));
vi.mock('@/lib/storageUrl', () => ({ requestNoteFileUrl: mocks.preview }));
vi.mock('@/lib/extractFile', () => ({ extractFile: mocks.extract, readStudyImage: vi.fn() }));
vi.mock('@/components/Layout', () => ({ default: ({ children }) => children }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));

beforeEach(() => {
  localStorage.clear();
  mocks.preview.mockResolvedValue({ signedUrl: 'https://example.invalid/demo.pdf' });
  mocks.one.mockResolvedValue({ data: { ...note, file_name: 'test.pdf', file_type: 'application/pdf' } });
  mocks.list.mockReturnValue({ data: [note] });
  mocks.extract.mockResolvedValue({ kind: 'text', text });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['fake']) }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('Study day', () => {
  it('rolls over at Istanbul midnight and handles year, leap day and month boundaries', () => {
    expect(studyDay(new Date('2026-12-31T20:59:59Z'))).toBe('2026-12-31');
    expect(studyDay(new Date('2026-12-31T21:00:00Z'))).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('distributes real course notes within the time budget and stops at the exam', () => {
    const plan = makePlan(
      [note, { ...note, id: 'n2' }, { ...note, id: 'n3' }, { ...note, id: 'n4', status: 'pending' }],
      note.course,
      addDays(day, 1),
      25,
      day,
    );
    expect(tasksFor(plan, day).map((x) => x.minutes)).toEqual([13, 12]);
    expect(tasksFor(plan, addDays(day, 1)).map((t) => t.id)).toEqual(['n3', 'n1']);
    expect(tasksFor(plan, addDays(day, 2))).toEqual([]);
    expect(() => makePlan([note], note.course, addDays(day, -1), 20, day)).toThrow();
    expect(() => makePlan([note], note.course, day, 0, day)).toThrow();
    expect(() => makePlan([], note.course, day, 20, day)).toThrow();
  });
  it('prioritises notes with unresolved mistakes while keeping future tasks stable', () => {
    const d = emptyJournal();
    const harder = { ...note, id: 'hard', title: 'Zor konu' };
    record(d, { ...source, id: harder.id }, 'q', 1, 'miss', day);
    const p = makePlan([note, harder], note.course, addDays(day, 2), 10, day, d.answers);
    expect(tasksFor(p, day)[0].id).toBe('hard');
    record(d, { ...source, id: harder.id }, 'q', 1, 'known', day);
    expect(tasksFor(p, day)[0].id).toBe('hard');
    expect(tasksFor(p, addDays(day, 1))[0].id).toBe(note.id);
  });
  it('counts attempts, unique wrong items and subsequent corrections in distinct weeks', () => {
    const j = emptyJournal();
    record(j, source, 'a', 1, 'surprise', addDays(day, -7));
    record(j, source, 'a', 1, 'miss', addDays(day, -6));
    record(j, source, 'a', 1, 'known', day);
    record(j, source, 'a', 1, 'known', day);
    record(j, source, 'b', 2, 'pass', day);
    expect(week(j, day)).toMatchObject({ right: 2, total: 3, fixed: 1, rate: 67, active: 2 });
    expect(week(j, addDays(day, -7))).toMatchObject({ total: 1, rate: 0 });
    expect(j.answers).toHaveLength(1);
    expect(j.answers[0].status).toBe('fixed');
    expect(week(emptyJournal(), day).rate).toBeNull();
    record(j, source, 'a', 1, 'miss', day);
    expect(j.answers[0].status).toBe('wrong');
  });
  it('prioritises wrong answers when due, then assigned notes, then a recent note', () => {
    const j = emptyJournal();
    expect(nextStudy(j, day).path).toBe('/notes');
    expect(nextStudy(j, day, note).path).toBe(noteLink(note.id));
    j.plans = [makePlan([note], note.course, day, 10, day)];
    expect(nextStudy(j, day).path).toBe(noteLink(note.id));
    j.done[day] = [note.id];
    expect(nextStudy(j, day).title).toBe('Bugünlük tamam');
    record(j, source, 'a', 1, 'miss', addDays(day, -1));
    expect(nextStudy(j, day).path).toContain('tekrar=a');
  });
  it('chooses three sourced questions, rematches a unique retry and rejects invented content', () => {
    const q = chooseCards(banks, source, emptyJournal());
    expect(q).toHaveLength(3);
    expect(q.every((v) => v.card.ref === 'Sayfa 2' && text.includes(v.card.evidence))).toBe(true);
    expect(chooseCards(banks, source, emptyJournal(), q[1].key)).toEqual([q[1]]);
    expect(chooseCards(banks, source, emptyJournal(), 'changed')).toEqual([]);
    expect(cardsFromText('Boş', '')).toEqual([]);
  });
  it('keeps browser journals separate and never stores note contents or answers', () => {
    const [card] = banks;
    saveGrade('me', source, card, 1, 'miss');
    expect(readJournal('me').data.answers[0].key).toBe(cardKey(source, card));
    expect(localStorage.getItem(storageKey('me'))).not.toContain(card.evidence);
    expect(readJournal('other').data.answers).toHaveLength(0);
    localStorage.setItem(storageKey('other'), '{"plans":[{}]}');
    expect(readJournal('other').saved).toBe(false);
  });
  it('requires preview permission and never fetches a rejected file', async () => {
    mocks.preview.mockResolvedValue({ signedUrl: null, error: 'Erişim yok' });
    await expect(
      loadDailySource('me', 'note', note.id, new AbortController().signal, vi.fn()),
    ).rejects.toThrow('Erişim yok');
    expect(mocks.preview).toHaveBeenCalledWith(note.id, 'preview');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('restores a studio question from the saved material', async () => {
    mocks.one.mockResolvedValue({
      data: {
        id: 'm',
        user_id: 'me',
        title: 'Başlık',
        course: 'Ders',
        material_type: 'summary',
        content: {
          sections: [{ heading: 'Başlık', content: text }],
          practice: [banks[0]],
          keyPoints: [],
          overview: '',
        },
      },
    });
    const result = await loadDailySource('me', 'material', 'm', new AbortController().signal, vi.fn());
    expect(result.bank[0]?.prompt).toBe(banks[0].prompt);
    expect(mocks.preview).not.toHaveBeenCalled();
  });
  it('renders the personal card and navigable tabs', () => {
    render(
      <MemoryRouter>
        <TodayPanel user="me" views={[{ note_id: note.id }]} notes={[note]} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Kendimi dene').closest('a')).toHaveAttribute('href', noteLink(note.id));
    expect(screen.getByText('Hata Defterim')).toBeInTheDocument();
  });
  it('lets the student create, complete, edit and remove a plan', async () => {
    render(
      <MemoryRouter initialEntries={['/study/gunluk']}>
        <StudyDayPage />
      </MemoryRouter>,
    );
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: note.course } });
    fireEvent.change(screen.getByLabelText('Sınav tarihi'), { target: { value: addDays(studyDay(), 1) } });
    fireEvent.click(screen.getByText('Planı oluştur'));
    fireEvent.click(screen.getByRole('checkbox'));
    expect(readJournal('me').data.done[studyDay()]).toEqual([note.id]);
    fireEvent.click(screen.getByText('Düzenle'));
    fireEvent.change(screen.getByLabelText('Günlük dakika'), { target: { value: '35' } });
    fireEvent.click(screen.getByText('Değişiklikleri kaydet'));
    expect(readJournal('me').data.plans[0].minutes).toBe(35);
    fireEvent.click(screen.getByText('Kaldır'));
    fireEvent.click(screen.getByText('Planı sil'));
    expect(readJournal('me').data.plans).toHaveLength(0);
  });
  it('moves wrong answers to the notebook, corrects a retry and updates the weekly report', async () => {
    render(
      <MemoryRouter initialEntries={[noteLink(note.id)]}>
        <StudyDayPage />
      </MemoryRouter>,
    );
    for (let n = 1; n <= 3; n++) {
      fireEvent.click(await screen.findByText('Bilmiyorum'));
      fireEvent.click(screen.getByText(n === 3 ? 'Sonucu gör' : 'Sonraki soru'));
    }
    expect(readJournal('me').data.answers).toHaveLength(3);
    fireEvent.click(screen.getByText('Hata Defterim'));
    fireEvent.click(screen.getAllByText('Yeniden çöz')[0]);
    const key = readJournal('me').data.answers[0].key;
    const item = banks.find((c) => cardKey(source, c) === key)!;
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: item.answer } });
    if (item.application) {
      fireEvent.click(screen.getByText('Yanıtla karşılaştır'));
      expect(screen.getByText(item.solution!)).toBeInTheDocument();
      fireEvent.click(screen.getByText('Doğru bildim'));
    } else fireEvent.click(screen.getByText('Kontrol et'));
    fireEvent.click(screen.getByText('Sonucu gör'));
    fireEvent.click(screen.getByText('Gelişimimi gör'));
    expect(screen.getByText('%25')).toBeInTheDocument();
    expect(screen.getByText('Soruyu çöz').closest('a')).toHaveAttribute(
      'href',
      expect.stringContaining('tekrar='),
    );
    expect(readJournal('me').data.answers[0].status).toBe('fixed');
  });
});
