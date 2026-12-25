import { useMemo, useLayoutEffect } from 'react';

type Message = { role: string; content: string; id?: string };
export type Flow = { live: boolean; shown: number; skipped: boolean };

// Keep the progressive preview and the saved answer on one clock. Never store animation state in a notebook.
export function useReplyFlow(messages: Message[], busy: boolean) {
  const last = messages[messages.length - 1];
  const sender = last?.role === 'user' ? last : messages[messages.length - 2];
  const senderKey = sender?.id ?? sender;
  // A preview without its question (e.g. switching notebooks) has no local cursor to resume.
  const flow = useMemo<Flow>(() => ({ live: false, shown: 0, skipped: senderKey == null }), [senderKey]);
  useLayoutEffect(() => {
    if (busy && last?.role === 'user') flow.live = true;
  }, [busy, last, flow]);
  return {
    preview: flow,
    forMessage: (message: Message) =>
      message === last && message.role === 'assistant' && flow.live ? flow : undefined,
  };
}

// Math, fenced code, Markdown links and inline formatting appear as complete spans.
export function wordEnds(text: string) {
  const ends: number[] = [];
  const parts =
    /\s+|```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\[[^\]\n]+\]\([^\n)]*\)|\*\*[^*\n]+\*\*|\S+/gu;
  let part: RegExpExecArray | null;
  while ((part = parts.exec(text))) if (part[0].trim()) ends.push(parts.lastIndex);
  if (ends.length) ends[ends.length - 1] = text.length;
  return ends;
}
