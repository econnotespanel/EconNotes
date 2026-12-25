import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import AcademicMarkdown from './AcademicMarkdown';

import { wordEnds, type Flow } from '@/lib/replyFlow';
import './ReplyText.css';

type Props = {
  content: string;
  className?: string;
  flow?: Flow;
  animate?: boolean;
  preview?: boolean;
  plain?: boolean;
};
export function ReplyText({
  content,
  className,
  flow,
  animate = false,
  preview = false,
  plain = false,
}: Props) {
  const enabled = !!flow || animate;
  const [reduce, setReduce] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const ends = useMemo(() => (enabled ? wordEnds(content) : []), [enabled, content]);
  const [shown, setShown] = useState(() => flow?.shown || 1);
  const [skip, setSkip] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const instant = !enabled || reduce || skip || !!flow?.skipped;
  const done = instant || shown >= ends.length;
  const visible = done ? content : content.slice(0, ends[shown - 1]);
  const pending = enabled && !instant && (!done || preview);
  useEffect(() => {
    if (!enabled) return;
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const update = () => setReduce(!!mq?.matches);
    mq?.addEventListener?.('change', update);
    return () => mq?.removeEventListener?.('change', update);
  }, [enabled]);

  const target = useRef(ends);
  useLayoutEffect(() => {
    target.current = ends;
    if (flow) flow.shown = instant ? ends.length : shown;
  }, [ends, flow, shown, instant]);
  useEffect(() => {
    if (done) return;
    let timer: number;
    const tick = () => {
      const n = target.current.length;
      setShown((i) => Math.min(n, i + 1));
      timer = window.setTimeout(tick, n > 200 ? 20 : 42);
    };
    timer = window.setTimeout(tick, 48);
    return () => window.clearTimeout(timer);
  }, [done]);

  // Follow growth only while the reader is at the end of the conversation.
  useLayoutEffect(() => {
    if (!enabled || !host.current) return;
    let parent = host.current.parentElement;
    while (parent && !/auto|scroll/.test(getComputedStyle(parent).overflowY)) parent = parent.parentElement;
    if (!parent || parent === document.body) return;
    const box = parent;
    let follow = box.scrollHeight - box.clientHeight - box.scrollTop < 100;
    const read = () => {
      follow = box.scrollHeight - box.clientHeight - box.scrollTop < 72;
    };
    const watcher =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (follow) box.scrollTop = box.scrollHeight;
          })
        : undefined;
    watcher?.observe(host.current);
    box.addEventListener('scroll', read, { passive: true });
    return () => {
      watcher?.disconnect();
      box.removeEventListener('scroll', read);
    };
  }, [enabled]);

  const body = plain ? (
    <div className={className}>{visible}</div>
  ) : (
    <AcademicMarkdown content={visible} className={className} />
  );
  if (!enabled) return body;
  return (
    <div ref={host} aria-busy={pending} className="min-w-0">
      <div aria-live={pending ? 'off' : 'polite'} className={pending ? 'reply-writing' : undefined}>
        {body}
      </div>
      {pending && (
        <div className="mt-1.5 flex items-center gap-2 text-[11px]">
          <button
            type="button"
            className="rounded px-1 py-1 font-medium opacity-80 underline underline-offset-4 hover:opacity-100"
            onClick={() => {
              if (flow) flow.skipped = true;
              setSkip(true);
            }}
          >
            Tümünü göster
          </button>
        </div>
      )}
    </div>
  );
}
