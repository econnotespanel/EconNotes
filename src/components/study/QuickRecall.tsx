import { StepHints } from '@/components/study/StepHints';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { changeJournal, readJournal, tabLink, type Source } from '@/lib/studyDay';
import { chooseCards, saveGrade } from '@/lib/dailyRecall';
import { gradeRecall, presentCard, recallAnswer, type RecallCard } from '@/lib/studyRehearsal';
import { loadDailySource } from '@/lib/dailySource';

type Session = { source: Source; questions: ReturnType<typeof chooseCards> };
type Props = { user: string; note: string; retry: string; returnTo?: string };
const action = 'min-h-11 rounded-xl bg-blue-700 px-5 font-bold text-white hover:bg-blue-800';

function Question({
  original,
  repeat,
  finish,
}: {
  original: RecallCard;
  repeat: boolean;
  finish: (success: boolean) => void;
}) {
  const q = presentCard(original, repeat);
  const options = q.format === 'boolean' ? ['Doğru', 'Yanlış'] : q.options;
  const written = q.format === 'written';
  const [value, setValue] = useState('');
  const [revealed, reveal] = useState(false);
  const submitted = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  const [outcome, setOutcome] = useState<boolean>();
  function answer(success: boolean) {
    if (submitted.current) return;
    submitted.current = true;
    setOutcome(success);
    finish(success);
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim() || revealed) return;
    reveal(true);
    if (!written) answer(gradeRecall(q, value, true) === 'known');
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <h2
        ref={heading}
        tabIndex={-1}
        className="whitespace-pre-line break-words text-lg font-semibold leading-relaxed outline-none sm:text-xl"
      >
        {q.prompt}
      </h2>
      {!revealed && <StepHints key={q.prompt} hints={q.hints} />}
      {options?.length ? (
        <fieldset disabled={revealed} className="grid min-w-0 gap-2.5">
          <legend className="sr-only">Cevabını seç</legend>
          {options.map((choice, i) => (
            <label
              key={i}
              className={
                'flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ' +
                (choice === value
                  ? 'border-blue-600 bg-blue-500/10 font-semibold'
                  : 'bg-card hover:bg-muted/60')
              }
            >
              <input
                type="radio"
                name="choice"
                checked={choice === value}
                onChange={() => setValue(choice)}
                className="size-4 shrink-0 accent-blue-700"
              />
              <span className="min-w-0 break-words">{choice}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <label className="block text-sm font-semibold">
          Cevabın
          <textarea
            rows={written ? 3 : 2}
            className="mt-2 block w-full rounded-xl border bg-background p-3 text-base font-normal"
            value={value}
            readOnly={revealed}
            placeholder={written ? 'Kendi cümlelerinle açıkla' : 'Eksik ifadeyi yaz'}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
      )}
      {!revealed ? (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className={action} disabled={!value.trim()}>
            {written ? 'Yanıtla karşılaştır' : 'Kontrol et'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            onClick={() => {
              reveal(true);
              answer(false);
            }}
          >
            Bilmiyorum
          </Button>
        </div>
      ) : (
        <div role="status" className="space-y-3 rounded-2xl bg-muted/60 p-4 text-sm leading-relaxed">
          <p className="font-bold">
            {outcome === undefined
              ? 'Kendi yanıtınla karşılaştır'
              : outcome
                ? 'Doğru cevap'
                : 'Tekrar için Hata Defterim’e eklendi'}
          </p>
          <p className="break-words">
            <strong>Yanıt</strong> · {q.answer}
            {q.solution && <span className="mt-2 block leading-6">{q.solution}</span>}
          </p>
          <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <BookOpen className="size-4 shrink-0" /> {q.ref || 'Notta geçen ifade'}
          </div>
          <blockquote className="break-words border-l-2 border-blue-600 pl-3">{q.evidence}</blockquote>
          {q.context && q.context !== q.evidence && (
            <details>
              <summary className="cursor-pointer font-semibold">Bağlamı gör</summary>
              <p className="mt-2 break-words">
                {q.context.slice(
                  Math.max(0, q.context.indexOf(q.evidence) - 180),
                  q.context.indexOf(q.evidence) + q.evidence.length + 180,
                )}
              </p>
            </details>
          )}
          {written && outcome === undefined && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => answer(false)} variant="outline">
                Tekrar etmeliyim
              </Button>
              <Button type="button" onClick={() => answer(true)} className={action}>
                Doğru bildim
              </Button>
            </div>
          )}
        </div>
      )}
    </form>
  );
}

export default function QuickRecall({ user, note, retry, returnTo }: Props) {
  const [session, setSession] = useState<Session>();
  const [step, setStep] = useState(0);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [attempt, bump] = useState(0);
  const [message, setMessage] = useState('Nota erişim kontrol ediliyor…');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function prepare() {
      try {
        setMessage('Kaynağa erişim kontrol ediliyor…');
        setError('');
        const data = readJournal(user).data;
        const past = retry ? data.answers.find((a) => a.key === retry) : null;
        if (retry && !past) throw new Error('Bu tekrar kaydı artık bulunamıyor.');
        const { source, bank } = await loadDailySource(
          user,
          past?.source.kind || 'note',
          past?.source.id || note,
          signal,
          (label) => {
            if (!signal.aborted) setMessage(label);
          },
        );
        if (signal.aborted) return;
        const questions = chooseCards(bank, source, data, retry);
        if (!questions.length)
          throw new Error(
            retry
              ? 'Kaynak değişti. Bu soru aynı biçimde bulunamadı.'
              : 'Bu nottan güvenilir bir soru hazırlanamadı. Metni okunabilen başka bir not seç.',
          );
        setSession({ source, questions });
      } catch (e) {
        if (!signal.aborted)
          setError(
            e instanceof Error && !(e instanceof TypeError)
              ? e.message
              : 'Kaynak yüklenemedi. Bağlantını kontrol et.',
          );
      }
    }
    void prepare();
    return () => controller.abort();
  }, [user, note, retry, attempt]);
  if (error)
    return (
      <div role="alert" className="space-y-4 rounded-2xl border bg-card p-6">
        <h2 className="font-bold">Prova açılamadı</h2>
        <p className="break-words text-sm">{error}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => bump((n) => n + 1)}>
            Tekrar dene
          </Button>
          <Link className="text-sm underline" to="/notes">
            Başka not seç
          </Link>
          {retry && (
            <Button
              asChild
              variant="ghost"
              onClick={() =>
                changeJournal(user, (d) => {
                  d.answers = d.answers.filter((a) => a.key !== retry);
                })
              }
            >
              <Link to={tabLink('hatalar')}>Bu tekrarı kaldır</Link>
            </Button>
          )}
        </div>
      </div>
    );
  if (!session)
    return (
      <p className="flex items-center gap-2 p-4" role="status">
        <Loader2 className="size-5 animate-spin" />
        {message}
      </p>
    );
  const { source, questions } = session;
  const current = questions[step];
  return (
    <section className="mx-auto max-w-2xl space-y-6 rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
      <div>
        <p className="break-words text-sm font-semibold text-blue-700 dark:text-blue-300">
          {source.course} · Akıllı Prova
        </p>
        <p className="mt-1 break-words text-sm text-muted-foreground">{source.title}</p>
      </div>
      {current ? (
        <>
          <div className="space-y-2">
            <p className="text-xs font-semibold">
              Soru {step + 1} / {questions.length}
            </p>
            <div
              role="progressbar"
              aria-label="Yanıtlanan sorular"
              aria-valuemin={0}
              aria-valuenow={step + Number(answered)}
              aria-valuemax={questions.length}
              className="flex gap-1.5"
            >
              {questions.map((q, i) => (
                <span
                  key={q.key}
                  className={
                    'h-1.5 flex-1 rounded-full ' +
                    (i < step + Number(answered) ? 'bg-blue-600' : i === step ? 'bg-blue-400/60' : 'bg-muted')
                  }
                />
              ))}
            </div>
            {!retry && questions.length < 3 && (
              <p className="text-xs text-muted-foreground">
                Bu kaynaktan {questions.length} doğrulanabilir soru çıkarılabildi.
              </p>
            )}
          </div>
          <Question
            key={current.key}
            original={current.card}
            repeat={!!retry}
            finish={(success) => {
              saveGrade(
                user,
                source,
                current.card,
                current.position,
                success ? 'known' : 'miss',
                !retry && step === questions.length - 1,
              );
              setScore((n) => n + Number(success));
              setAnswered(true);
            }}
          />
          {answered && (
            <Button
              className={action}
              onClick={() => {
                setStep((s) => s + 1);
                setAnswered(false);
              }}
            >
              {step === questions.length - 1 ? 'Sonucu gör' : 'Sonraki soru'}{' '}
              <ArrowRight className="ml-2 size-4" />
            </Button>
          )}
        </>
      ) : (
        <div role="status" className="space-y-3">
          <h2 className="text-2xl font-bold">Prova tamamlandı</h2>
          <p>
            {questions.length} soruda {score} doğru.{' '}
            {score < questions.length
              ? 'Zorlandığın sorular Hata Defterim’de.'
              : 'Bu oturumdaki tüm soruları doğru yanıtladın.'}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button asChild className={action}>
              <Link to={returnTo || '/'}>{returnTo ? 'Planıma dön' : 'Bugünlük tamam'}</Link>
            </Button>
            <Link
              className="text-sm font-semibold underline"
              to={tabLink(score < questions.length ? 'hatalar' : 'hafta')}
            >
              {score < questions.length ? 'Hata Defterim' : 'Gelişimimi gör'}
            </Link>
          </div>
        </div>
      )}
      {source.kind === 'note' && (
        <Link
          className="inline-block text-sm text-muted-foreground underline"
          to={'/notes?q=' + encodeURIComponent(source.title)}
        >
          Kaynak nota dön
        </Link>
      )}
    </section>
  );
}
