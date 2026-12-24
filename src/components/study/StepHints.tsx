import { useState } from 'react';
import { Lightbulb } from 'lucide-react';

export function StepHints({ hints }: { hints?: string[] }) {
  const [count, setCount] = useState(0);
  if (!Array.isArray(hints) || !hints.length) return null;
  return (
    <div className="space-y-2 text-sm">
      {hints.slice(0, count).map((hint, index) => (
        <p key={index} className="rounded-xl border-l-2 border-blue-600 bg-blue-500/5 p-3 leading-6">
          <b>{index + 1}. ipucu </b>
          {hint}
        </p>
      ))}
      {count < hints.length && (
        <button
          type="button"
          onClick={() => setCount((n) => Math.min(hints.length, n + 1))}
          className="inline-flex min-h-10 items-center gap-1.5 font-medium text-blue-700 dark:text-blue-300"
        >
          <Lightbulb className="size-4" />
          {count ? 'Bir ipucu daha' : 'İlk ipucunu göster'}
        </button>
      )}
    </div>
  );
}
