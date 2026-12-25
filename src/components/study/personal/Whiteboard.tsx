import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Eraser, PenLine, Undo2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AcademicMarkdown from '@/components/AcademicMarkdown';
import { supabase } from '@/integrations/supabase/client';
import { checkLine } from '@/lib/studyFoundations';
import { field, panel } from './styles';

type Point = [number, number];
type Stroke = { erase: boolean; pts: Point[] };
function render(canvas: HTMLCanvasElement, strokes: Stroke[]) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const line of strokes) {
    ctx.lineWidth = line.erase ? 40 : 5;
    ctx.strokeStyle = line.erase ? '#ffffff' : '#142343';
    ctx.beginPath();
    const [x, y] = line.pts[0];
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y);
    for (const [a, b] of line.pts) ctx.lineTo(a, b);
    ctx.stroke();
  }
}
export default function Whiteboard({ localOnly }: { localOnly: boolean }) {
  const board = useRef<HTMLCanvasElement>(null);
  const saved = useRef<Stroke[]>([]);
  const current = useRef<{ id: number; line: Stroke }>();
  const [count, setCount] = useState(0);
  const [erase, tool] = useState(false);
  const [question, setQuestion] = useState('');
  const [lines, setLines] = useState('');
  const [reply, respond] = useState('');
  const [error, report] = useState('');
  const [loading, busy] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => {
    render(board.current!, []);
    return () => {
      pending.current?.abort();
      pending.current = undefined;
    };
  }, []);
  const invalidate = () => {
    pending.current?.abort();
    pending.current = undefined;
    busy(false);
    respond('');
    report('');
  };
  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const el = e.currentTarget,
      rect = el.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) * el.width) / rect.width,
      ((e.clientY - rect.top) * el.height) / rect.height,
    ];
  };
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (current.current || e.button !== 0) return;
    if (count >= 250) {
      report('Tahta doldu. Bir çizgiyi geri al veya tahtayı temizle.');
      return;
    }
    invalidate();
    e.currentTarget.setPointerCapture(e.pointerId);
    current.current = { id: e.pointerId, line: { erase, pts: [point(e)] } };
    render(e.currentTarget, [...saved.current, current.current.line]);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const pen = current.current;
    if (!pen || e.pointerId !== pen.id || pen.line.pts.length >= 3000) return;
    pen.line.pts.push(point(e));
    const ctx = e.currentTarget.getContext('2d');
    const [x, y] = pen.line.pts[pen.line.pts.length - 2];
    if (ctx) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(...pen.line.pts[pen.line.pts.length - 1]);
      ctx.stroke();
    }
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    if (current.current?.id !== e.pointerId) return;
    saved.current.push(current.current.line);
    current.current = undefined;
    setCount(saved.current.length);
  }
  function undo(clear = false) {
    invalidate();
    current.current = undefined;
    saved.current = clear ? [] : saved.current.slice(0, -1);
    setCount(saved.current.length);
    render(board.current!, saved.current);
  }
  async function inspect() {
    if (localOnly || loading || !count || !board.current) return;
    invalidate();
    const controller = new AbortController();
    pending.current = controller;
    busy(true);
    const timer = setTimeout(() => controller.abort(), 35000);
    try {
      const image = board.current.toDataURL('image/png').split(',')[1];
      if (!image || image.length >= 4500000) throw new Error();
      const { data, error } = await supabase.functions.invoke('study-coach', {
        signal: controller.signal,
        body: {
          materialTitle: 'Akıllı tahta',
          materialType: 'quiz',
          materialContent: { overview: question.trim() || 'Çizimdeki çözüm' },
          coachMode: 'step_by_step',
          images: [{ name: 'tahta.png', mimeType: 'image/png', data: image }],
          messages: [
            {
              role: 'user',
              content:
                'Görseldeki işlem satırlarını sırayla oku. Okunamayan işaretleri tahmin etme. İlk hatalı adımı ve nedenini göster. Sonucu söylemeden tek bir sonraki adım öner. Hata yoksa kısa bir doğrulama yap.',
            },
          ],
        },
      });
      if (error || typeof data?.reply !== 'string' || !data.reply.trim()) throw new Error();
      if (pending.current === controller) respond(data.reply);
    } catch {
      if (pending.current === controller)
        report('Çizim incelenemedi. Yeniden dene veya eşitlikleri aşağıya yaz.');
    } finally {
      clearTimeout(timer);
      if (pending.current === controller) {
        busy(false);
        pending.current = undefined;
      }
    }
  }
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">Akıllı tahta</h2>
      <input
        aria-label="Tahta sorusu"
        placeholder="Soru veya verilenler (isteğe bağlı)"
        maxLength={600}
        className={field}
        value={question}
        onChange={(e) => {
          invalidate();
          setQuestion(e.target.value);
        }}
      />
      <div className="flex flex-wrap items-center gap-1">
        {(
          [
            ['Kalem', PenLine, false],
            ['Silgi', Eraser, true],
          ] as const
        ).map(([label, Icon, active]) => (
          <Button
            key={label}
            variant={erase === active ? 'default' : 'outline'}
            size="sm"
            aria-pressed={erase === active}
            onClick={() => tool(active)}
          >
            <Icon />
            {label}
          </Button>
        ))}
        <Button
          aria-label="Son çizgiyi geri al"
          title="Geri al"
          size="icon"
          variant="ghost"
          disabled={!count}
          onClick={() => undo()}
        >
          <Undo2 />
        </Button>
        <Button
          aria-label="Tahtayı temizle"
          title="Tahtayı temizle"
          size="icon"
          variant="ghost"
          disabled={!count}
          onClick={() => undo(true)}
        >
          <Trash2 />
        </Button>
      </div>
      <canvas
        width="1200"
        height="720"
        aria-label="Çözüm tahtası"
        ref={board}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onLostPointerCapture={end}
        onPointerCancel={end}
        className="block w-full touch-none cursor-crosshair rounded-xl border border-blue-200 bg-white"
      />
      {!localOnly ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={!count || loading} onClick={() => void inspect()}>
            {loading ? 'İnceleniyor…' : 'Çizimi AI ile incele'}
          </Button>
          <p className="min-w-40 flex-1 text-xs leading-5 text-muted-foreground">
            İncelemeye bastığında çizimin ve soru metnin gönderilir. Kişisel bilgi yazma.
          </p>
        </div>
      ) : (
        <p className="text-sm">
          Yerel modda çizim bu cihazda kalır. Aşağıda sayısal adımları kontrol edebilirsin.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      {reply && (
        <div role="status" className={panel}>
          <b>AI Koç</b>
          <AcademicMarkdown content={reply} />
        </div>
      )}
      <div className={panel}>
        <h3 className="font-semibold">Satır satır işlem kontrolü</h3>
        <p className="text-xs leading-5 text-muted-foreground">
          Her satıra bir sayısal eşitlik yaz. Dört işlem, parantez ve ondalık virgül desteklenir. Sonuçlar
          cihazında hesaplanır.
        </p>
        <textarea
          rows={3}
          aria-label="İşlem satırları"
          placeholder={'120 − 100 = 20\n20 / 100 = 0,20'}
          className={field + ' font-mono'}
          value={lines}
          maxLength={1200}
          onChange={(e) => setLines(e.target.value)}
        />
        <div aria-live="polite">
          {lines.split('\n').map((line, i) => {
            const result = checkLine(line);
            return line.trim() ? (
              <p
                key={i}
                className={
                  result.ok === null
                    ? 'text-muted-foreground'
                    : result.ok
                      ? 'text-primary'
                      : 'text-destructive'
                }
              >
                {i + 1}. satır · {result.detail}
              </p>
            ) : null;
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Kişisel çalışmayı kapattığında çizimler ve işlemler silinir.
        </p>
      </div>
    </section>
  );
}
