import {ReplyText} from '@/components/ReplyText';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Volume2, Square } from 'lucide-react';
import type { ExtractedSourceItem, OpenEndedGradeResult } from '@/types/study';
import { guideSentences } from '@/lib/studyGuide';
import { caseQuestions } from '@/lib/appliedPractice';
import { findBooks } from '@/lib/studyDiscovery';
import { routedGradeOpenEnded } from '@/lib/neural/engineRouter';
import { garbledText, uncertainLine } from '@/lib/sourceReadability';
import { subjectOf, type Evidence } from '@/lib/studyInsights';
import { Button } from '@/components/ui/button';
import type { SpeechRecognitionLike } from '../neural/NeuralLiveCapture';
import { field, panel } from './styles';

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};
const books = ['enflasyon', 'regresyon', 'arz', 'esneklik', 'çarpan'].map((k) => findBooks(k)[0]);
type Turn = { prompt: string; reference: string; hint: string; retry?: boolean };

// Include at most one guided retry for each missed question. Earlier prompts stay stable for review.
export function followUps(base: Turn[], marks: boolean[]): Turn[] {
  const result: Turn[] = [];
  for (const item of base) {
    const i = result.length;
    const extend = i > 0 && marks[i - 1] === true && !result[i - 1].retry;
    result.push(
      extend
        ? {
            ...item,
            prompt: item.prompt + ' Sonucu değiştirebilecek bir varsayımı da belirt.',
            reference: item.reference + ' Varsayım değiştiğinde sonucun neden farklılaşacağını açıkla.',
          }
        : item,
    );
    if (marks[i] === false)
      result.push({
        retry: true,
        prompt: 'Kısa tekrar · ' + item.prompt + ' Bu kez yalnızca ilk adımı ve gerekçesini açıkla.',
        hint: item.hint,
        reference:
          'Yalnızca temel kavramı veya ilk doğru adımı ve gerekçesini değerlendir. Tam çözüm ' +
          item.reference,
      });
  }
  return result;
}
export function oralTurns(title: string, body: string): Turn[] {
  const evidence = guideSentences(body)
    .filter(
      (line) =>
        line.length >= 28 &&
        line.length < 350 &&
        !garbledText(line) &&
        !uncertainLine(line) &&
        !line.includes('://') &&
        !/^(Örnek olay ·|Çözüm ·|Kaynakça|Kendini sına|Ana savın|Bağlantı kur)/.test(line),
    )
    .slice(0, 80);
  const first = evidence[0],
    second = evidence[1];
  if (!first) return [];
  const topic = subjectOf(first) || title;
  const applied = caseQuestions([{ id: 'oral', title, ref: title, evidence }]);
  const turns = [
    {
      prompt:
        topic +
        ' konusunda birbirine benzeyen iki durum kur. Ana fikir birinde neden geçerliyken diğerinde geçersiz kalır?',
      reference: first + ' İki örneği ayıran koşulun sonuca etkisini gerekçelendir.',
      hint: 'Bir koşul seç. Diğer her şeyi sabit tutup yalnızca o koşulu değiştir.',
    },
  ];
  if (second)
    turns.push({
      prompt:
        '“' +
        first +
        '” ve “' +
        second +
        '” İkinci yargı ilkinden zorunlu olarak çıkar mı? Bir örnek veya karşı örnekle savun.',
      reference: first + ' ' + second + ' İki yargı arasındaki ilişkiyi ve gerekiyorsa ek varsayımı açıkla.',
      hint: 'Önce koşulu, ardından nasıl bir sonuç doğurduğunu anlat.',
    });
  for (const q of applied)
    turns.push({
      prompt: q.prompt.replace('Örnek olay · ', '') + ' Yöntemini açıkla.',
      reference: q.answer + ' ' + q.solution,
      hint: q.hints![0],
    });
  if (turns.length < 3)
    turns.push({
      prompt:
        '“' + (evidence[2] || first) + '” Bu bilgi yanlış yorumlansa ne olur? Bir karşı örnekle düzelt.',
      reference: (evidence[2] || first) + ' İfade ve karşı örnek arasındaki sınırı gerekçelendir.',
      hint: 'İfadede neyin sabit kaldığını düşün.',
    });
  return turns.slice(0, 4);
}
export default function Interview({
  active,
  sources,
  localOnly,
  record,
}: {
  active: boolean;
  sources: ExtractedSourceItem[];
  localOnly: boolean;
  record: (e: Evidence) => void;
}) {
  const [selection, select] = useState(0);
  const choices = useMemo(
    () => [...sources.map((s) => ({ title: s.name, body: s.text })), ...books],
    [sources],
  );
  const item = choices[selection] || choices[0];
  const baseTurns = useMemo(() => oralTurns(item.title, item.body), [item]);
  const [idx, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [feedback, show] = useState<OpenEndedGradeResult>();
  const [review, compare] = useState(false);
  const [marks, mark] = useState<boolean[]>([]);
  const turns = useMemo(() => followUps(baseTurns, marks), [baseTurns, marks]);
  const [loading, setLoading] = useState(false);
  const [error, report] = useState('');
  const [listening, listen] = useState(false);
  const [speaking, speak] = useState(false);
  const [started, start] = useState(Date.now);
  useEffect(() => {
    if (active) start(Date.now());
  }, [active]);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  const version = useRef(0);
  const Recognition =
    (window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition;
  const turn = turns[idx];
  const stopAudio = () => {
    if (speech.current) {
      speech.current = null;
      window.speechSynthesis?.cancel();
    }
    const mic = recognition.current;
    if (mic) {
      recognition.current = null;
      mic.onend = mic.onresult = mic.onerror = null;
      try {
        mic.stop();
      } catch {
        /* already stopped */
      }
    }
  };
  useEffect(() => {
    if (!active) {
      listen(false);
      speak(false);
      setLoading(false);
    }
    return () => {
      version.current++;
      stopAudio();
    };
  }, [active]);
  function read() {
    if (!window.speechSynthesis || !turn) return;
    stopAudio();
    listen(false);
    if (speaking) {
      speak(false);
      return;
    }
    const line = new SpeechSynthesisUtterance(turn.prompt);
    line.lang = 'tr-TR';
    line.rate = 0.96;
    line.onend = line.onerror = () => {
      if (speech.current === line) {
        speak(false);
        speech.current = null;
      }
    };
    speech.current = line;
    speak(true);
    window.speechSynthesis.speak(line);
  }
  function toggleMic() {
    if (!Recognition || localOnly) return;
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    stopAudio();
    speak(false);
    report('');
    try {
      const mic = new Recognition();
      recognition.current = mic;
      mic.lang = 'tr-TR';
      mic.continuous = false;
      mic.interimResults = false;
      mic.onresult = (e) => {
        if (mic !== recognition.current) return;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const line = e.results[i];
          if (line.isFinal) setAnswer((prev) => (prev + ' ' + line[0].transcript).trim().slice(0, 2500));
        }
      };
      mic.onend = () => {
        if (recognition.current === mic) {
          recognition.current = null;
          listen(false);
        }
      };
      mic.onerror = () => {
        if (recognition.current === mic) {
          report('Ses alınamadı. Mikrofon iznini kontrol et veya cevabını yaz.');
          listen(false);
          recognition.current = null;
        }
      };
      mic.start();
      listen(true);
    } catch {
      stopAudio();
      listen(false);
      report('Mikrofon başlatılamadı. Yanıtını yazabilirsin.');
    }
  }
  function finish(right: boolean) {
    mark((old) => [...old, right]);
    record({
      topic: subjectOf(turn.prompt) || subjectOf(item.title) || item.title.slice(0, 75),
      kind: 'oral',
      right,
      at: Date.now(),
      seconds: Math.floor((Date.now() - started) / 1000),
    });
  }
  const graded = marks.length > idx;
  function reset(i: number) {
    version.current++;
    stopAudio();
    speak(false);
    listen(false);
    setLoading(false);
    show(undefined);
    setAnswer('');
    compare(false);
    report('');
    setIndex(i);
    start(Date.now());
    if (!i) {
      mark([]);
    }
  }
  async function grade() {
    if (localOnly || !turn || graded || loading || !answer.trim()) return;
    const token = ++version.current;
    setLoading(true);
    report('');
    let timer: ReturnType<typeof setTimeout>;
    try {
      const response = await Promise.race([
        routedGradeOpenEnded({
          topic: item.title.slice(0, 100),
          question: turn.prompt,
          rubricAnswer: turn.reference,
          studentAnswer: answer.trim(),
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error()), 35000);
        }),
      ]);
      if (token !== version.current) return;
      if (
        !Number.isFinite(response.score) ||
        typeof response.feedback !== 'string' ||
        !response.feedback.trim() ||
        response.feedback.startsWith('Cevabınız örnek çözümdeki anahtar')
      )
        throw new Error();
      const score = Math.max(0, Math.min(100, Math.round(response.score)));
      show({ ...response, score });
      compare(true);
      finish(score >= 60);
    } catch {
      if (version.current === token) {
        report('AI değerlendirmesi alınamadı. Kaynakla karşılaştırıp kendin değerlendirebilirsin.');
        compare(true);
      }
    } finally {
      clearTimeout(timer!);
      if (version.current === token) setLoading(false);
    }
  }
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">AI sözlü sınav</h2>
      <select
        aria-label="Sözlü konusu"
        className={field}
        value={selection}
        onChange={(e) => {
          reset(0);
          select(Number(e.target.value));
        }}
      >
        {choices.map((s, i) => (
          <option key={i} value={i}>
            {i < sources.length ? 'Notum' : 'Hazır ders'} · {s.title}
          </option>
        ))}
      </select>
      {!turns.length ? (
        <p>Bu notta okunabilir metin bulunamadı. Başka bir kaynak seç.</p>
      ) : !turn ? (
        <div className={panel}>
          <b>
            Sözlü tamamlandı · {marks.filter(Boolean).length}/{turns.length} başarılı yanıt
          </b>
          {marks.map((right, i) => (
            <details key={i}>
              <summary className="cursor-pointer">
                {i + 1}. soru · {right ? 'Başarılı' : 'Yeniden çalış'}
              </summary>
              <p>{turns[i].prompt}</p>
              <p>{turns[i].reference}</p>
            </details>
          ))}
          <Button onClick={() => reset(0)}>Tekrar başla</Button>
        </div>
      ) : (
        <div className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-primary">
              Soru {idx + 1} / {turns.length}
            </span>
            {!localOnly && !!window.speechSynthesis && (
              <Button variant="outline" size="sm" onClick={read}>
                <Volume2 />
                {speaking ? 'Sesi durdur' : 'Soruyu dinle'}
              </Button>
            )}
          </div>
          <p className="text-base font-semibold leading-7">{turn.prompt}</p>
          {turn.retry && <p className="rounded-xl bg-muted p-3">İpucu · {turn.hint}</p>}
          <textarea
            className={field}
            aria-label="Sözlü yanıtın"
            placeholder="Yanıtını anlat veya yaz…"
            rows={4}
            maxLength={2500}
            value={answer}
            readOnly={review || loading || listening}
            onChange={(e) => setAnswer(e.target.value)}
          />
          {error && <p role="alert">{error}</p>}
          {!review ? (
            <>
              <div className="flex flex-wrap gap-2">
                {Recognition && !localOnly && (
                  <Button variant="outline" disabled={loading} onClick={toggleMic}>
                    {listening ? <Square /> : <Mic />}
                    {listening ? 'Kaydı bitir' : 'Konuş'}
                  </Button>
                )}
                {!localOnly && (
                  <Button
                    onClick={() => void grade()}
                    disabled={loading || listening || answer.trim().length < 8}
                  >
                    {loading ? 'İnceleniyor…' : 'AI ile değerlendir'}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  disabled={loading || listening || !answer.trim()}
                  onClick={() => compare(true)}
                >
                  Kendim değerlendireyim
                </Button>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                {localOnly
                  ? 'Yerel modda yazılı yanıtını kaynakla karşılaştırabilirsin.'
                  : (Recognition
                      ? 'Ses, tarayıcının konuşma hizmetinde işlenebilir. '
                      : 'Bu tarayıcıda yanıtını yazabilirsin. ') +
                    'AI değerlendirmesinde soru, kaynak yanıt ve düzenlediğin metin gönderilir. 60/100 ve üzeri başarılı sayılır.'}
              </p>
            </>
          ) : (
            <>
              {feedback && (
                <div role="status">
                  <b>AI değerlendirmesi · {feedback.score}/100</b>
                  <ReplyText animate plain content={feedback.feedback}/>
                  {Array.isArray(feedback.missingConcepts) &&
                    feedback.missingConcepts.some((x) => typeof x === 'string' && x.trim()) && (
                      <p className="mt-1 text-muted-foreground">
                        Tekrar et ·{' '}
                        {feedback.missingConcepts
                          .filter((x) => typeof x === 'string' && x.trim())
                          .slice(0, 3)
                          .join(' · ')}
                      </p>
                    )}
                </div>
              )}
              <div className="rounded-xl bg-muted/60 p-3">
                <b>Kontrol noktası</b>
                <p>{turn.reference}</p>
              </div>
              {!graded ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => finish(false)}>
                    Eksiklerim var
                  </Button>
                  <Button onClick={() => finish(true)}>Doğru anlattım</Button>
                </div>
              ) : (
                <Button
                  onClick={() => {
                    reset(idx + 1);
                  }}
                >
                  {idx + 1 === turns.length
                    ? 'Sonucu gör'
                    : turns[idx + 1]?.retry
                      ? 'İpucuyla devam et'
                      : marks[idx] && !turn.retry
                        ? 'Zorluğu artır'
                        : 'Sonraki soru'}
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
