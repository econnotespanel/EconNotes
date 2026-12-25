import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, Loader2, NotebookPen, Square, X } from 'lucide-react';
import { ReplyText } from '@/components/ReplyText';
import { useReplyFlow } from '@/lib/replyFlow';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  askFocusedCoach,
  type CoachTurn,
  type Focus,
  type Prompt,
  type CoachMaterial,
} from '@/lib/studyCoachFocus';
import type { CoachMode } from '@/types/study';

interface Props {
  material: CoachMaterial;
  injectedPrompt?: Prompt | null;
  focus?: Focus;
}
const modes = [
  ['socratic', 'İpucuyla ilerle'],
  ['step_by_step', 'Adım adım çöz'],
  ['reinforce', 'Örnekle pekiştir'],
  ['feynman', 'Basitçe anlat'],
  ['tutor', 'Kaynaktan açıkla'],
  ['deep_research', 'Derinleştir'],
];

export function NeuralCoachPanel({ material, injectedPrompt, focus }: Props) {
  const [mode, setMode] = useState<CoachMode>('socratic');
  const [messages, setMessages] = useState<CoachTurn[]>([]);
  const [tab, setTab] = useState('coach');
  const [input, setInput] = useState('');
  const [stream, setStream] = useState('');
  const [busy, setBusy] = useState(false);
  const current = useRef<AbortController | null>(null);
  const lastId = useRef<number>();
  const feed = useRef<HTMLDivElement>(null);
  const key = 'econnotes:study-scratch:' + material.id;
  const [scratch, setScratch] = useState(() => {
    try {
      return localStorage.getItem(key) || '';
    } catch {
      return '';
    }
  });
  const [saved, setSaved] = useState(true);
  const active = focus || injectedPrompt?.focus;
  const locked = active?.locked;
  const reveal = useReplyFlow(messages, busy);
  const last = messages[messages.length - 1];

  useEffect(() => {
    const node = feed.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, stream, tab, busy]);

  function cancel() {
    current.current?.abort();
    current.current = null;
    setStream('');
    setBusy(false);
  }
  async function send(raw: string, selected = mode, context = active, fresh = false) {
    const text = raw.trim();
    if (!text || (current.current && !fresh)) return;
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    const history: CoachTurn[] = [...(fresh ? [] : messages), { role: 'user', content: text }];
    setTab('coach');
    setInput('');
    setMode(selected);
    setBusy(true);
    setMessages(history);
    setStream('');
    try {
      const reply = await askFocusedCoach(material, context, history, selected, setStream, controller.signal);
      if (current.current === controller) setMessages([...history, reply]);
    } catch {
      if (!controller.signal.aborted)
        setMessages([
          ...history,
          { role: 'assistant', content: 'Yanıt alınamadı.', meta: 'Yanıt alınamadı' },
        ]);
    } finally {
      if (current.current === controller) cancel();
    }
  }

  useEffect(
    () => () => {
      current.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!injectedPrompt?.text || lastId.current === injectedPrompt.id) return;
    // Defer until this panel has actually mounted (including StrictMode).
    const invoke = window.setTimeout(() => {
      lastId.current = injectedPrompt.id;
      void send(injectedPrompt.text, injectedPrompt.mode || 'socratic', injectedPrompt.focus || focus, true);
    }, 0);
    return () => clearTimeout(invoke);
    // The parent supplies a new id for every explicit request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedPrompt?.id]);
  return (
    <div className="flex h-[min(690px,calc(100dvh-7rem))] min-h-[300px] flex-col rounded-2xl border bg-card p-3 text-card-foreground shadow-sm">
      <Tabs className="flex min-h-0 flex-1 flex-col" value={tab} onValueChange={setTab}>
        <TabsList className="grid shrink-0 grid-cols-2">
          <TabsTrigger className="gap-1 text-xs" value="coach">
            <Bot className="size-4" /> AI Koç
          </TabsTrigger>
          <TabsTrigger className="gap-1 text-xs" value="notes">
            <NotebookPen className="size-4" />
            Notlarım
          </TabsTrigger>
        </TabsList>
        <TabsContent
          value="coach"
          className="flex min-h-0 flex-1 flex-col gap-2 data-[state=inactive]:hidden"
        >
          <p className="truncate text-xs font-semibold text-primary">{active?.title || material.title}</p>
          {locked ? (
            <p className="text-xs text-muted-foreground">
              Yanıtını kontrol edene kadar yalnızca ipucu alırsın.
            </p>
          ) : (
            <select
              value={mode}
              aria-label="Koç yöntemi"
              onChange={(e) => setMode(e.target.value as CoachMode)}
              className="min-h-9 rounded-lg border bg-background px-2 text-sm"
            >
              {modes.map(([v, label]) => (
                <option value={v} key={v}>
                  {label}
                </option>
              ))}
            </select>
          )}
          <div
            ref={feed}
            role="log"
            aria-label="Koç konuşması"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-xl bg-muted/35 p-2 text-sm"
          >
            {!messages.length && (
              <p className="p-2 leading-6">
                {active?.text.slice(0, 300) ||
                  'Hangi adımda zorlandın? Önce ne denediğini anlat, birlikte ilerleyelim.'}
              </p>
            )}
            {messages.map((msg, i) => (
              <div
                key={i}
                className={
                  '[overflow-wrap:anywhere] rounded-xl border p-3 ' +
                  (msg.role === 'user' ? 'ml-5 bg-primary/10' : 'bg-card')
                }
              >
                <ReplyText flow={reveal.forMessage(msg)} content={msg.content} className="text-sm" />
                {msg.meta && <p className="mt-2 text-xs text-muted-foreground">{msg.meta}</p>}
              </div>
            ))}
            {busy && (
              <div className="p-2" role="status">
                {stream ? <ReplyText preview flow={reveal.preview} content={stream}/> : (
                  <>
                    <Loader2 className="mr-1 inline size-4 animate-spin" />
                    Yanıt hazırlanıyor…
                  </>
                )}
              </div>
            )}
            {!busy &&
              (last?.meta?.startsWith('AI bağlantısı') ||
                last?.meta === 'Yanıt alınamadı' ||
                last?.role === 'user') && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void send(
                      [...messages].reverse().find((m) => m.role === 'user')?.content || '',
                      mode,
                      active,
                      true,
                    )
                  }
                >
                  Tekrar dene
                </Button>
              )}
          </div>
          <div className="flex gap-1 overflow-x-auto">
            {(locked
              ? ['İpucu ver', 'İlk adımım ne olmalı?']
              : ['Örnekle açıkla', 'Beni sınayacak bir soru sor']
            ).map((s, i) => (
              <button
                key={s}
                disabled={busy}
                className="min-h-9 shrink-0 rounded-full border px-2 text-xs hover:bg-muted"
                onClick={() => void send(s, locked || i ? 'socratic' : 'reinforce')}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <Textarea
              aria-label="Koça sor"
              placeholder="Sorunu yaz…"
              rows={2}
              maxLength={6000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              className="min-h-12 resize-none text-sm"
            />
            {busy ? (
              <Button aria-label="Yanıtı durdur" variant="outline" className="h-auto" onClick={cancel}>
                <Square className="size-4" />
              </Button>
            ) : (
              <Button
                aria-label="Koça gönder"
                disabled={!input.trim()}
                className="h-auto"
                onClick={() => void send(input)}
              >
                <ArrowUp className="size-5" />
              </Button>
            )}
          </div>
        </TabsContent>
        <TabsContent
          value="notes"
          className="flex min-h-0 flex-1 flex-col gap-2 data-[state=inactive]:hidden"
        >
          <p className="text-xs">
            {saved ? 'Bu materyalin notları tarayıcında saklanır.' : 'Tarayıcı kaydı kullanılamıyor.'}
          </p>
          <Textarea
            aria-label="Çalışma notum"
            className="flex-1 resize-none text-sm"
            value={scratch}
            onChange={(e) => {
              setScratch(e.target.value);
              try {
                localStorage.setItem(key, e.target.value);
                setSaved(true);
              } catch {
                setSaved(false);
              }
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// A native modal stays in the player's fullscreen subtree and restores keyboard focus.
export function CoachDrawer({ onClose, ...props }: Props & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      aria-label="AI Koç"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[96dvh] w-[94vw] max-w-md select-text overflow-auto rounded-2xl border bg-background p-2 text-foreground shadow-xl backdrop:bg-slate-950/60 sm:mr-5"
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="mb-1 flex items-center justify-between px-2">
        <strong className="text-sm">EconNotes · AI Koç</strong>
        <Button onClick={onClose} aria-label="Koçu kapat" size="icon" variant="ghost">
          <X className="size-4" />
        </Button>
      </div>
      <NeuralCoachPanel {...props} />
    </dialog>
  );
}
