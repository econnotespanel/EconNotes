import type { ReactNode } from 'react';
import { Clock3, X } from 'lucide-react';

interface ActivityProps {
  title: string;
  status: string;
  icon: ReactNode;
  ready?: boolean;
  dismissLabel: string;
  onOpen: () => void;
  onDismiss: () => void;
}

export function ActivityCard({ title, status, icon, ready, dismissLabel, onOpen, onDismiss }: ActivityProps) {
  return (
    <div data-activity-card="" className="pointer-events-auto relative isolate flex min-h-[70px] w-full items-center overflow-hidden rounded-[20px] border border-blue-300/35 bg-gradient-to-br from-[#061a44] via-[#103987] to-[#185bd2] text-white shadow-[0_8px_22px_-9px_rgba(7,42,111,0.52)]">
      <svg aria-hidden="true" viewBox="0 0 116 72" className="pointer-events-none absolute right-0 top-0 -z-10 h-full text-sky-200/15" fill="none" stroke="currentColor">
        <path d="M4 82Q84 68 82-9M28 84Q100 66 96-10M49 86Q114 64 110-11" />
      </svg>
      <button type="button" onClick={onOpen} className="group flex min-w-0 flex-1 items-center gap-2.5 self-stretch rounded-[18px] p-2.5 pr-1.5 text-left transition-colors hover:bg-white/[0.07] focus-visible:outline focus-visible:-outline-offset-4 focus-visible:outline-sky-200">
        <span aria-hidden="true" className="relative grid size-11 shrink-0 place-items-center rounded-[14px] border border-sky-200/25 bg-white/10 text-sky-100 shadow-inner motion-safe:transition-transform motion-safe:group-hover:scale-105">
          {icon}
          {ready && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-[#103987] bg-cyan-300" />}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold leading-5 tracking-tight">{title}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium leading-4 text-blue-100 tabular-nums">
            <Clock3 className="size-3.5 shrink-0 text-cyan-200" />{status}
          </span>
        </span>
      </button>
      <span aria-hidden="true" className="h-7 w-px shrink-0 bg-white/20" />
      <button type="button" onClick={onDismiss} aria-label={dismissLabel}
        className="grid size-11 shrink-0 place-items-center rounded-full text-blue-100 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline focus-visible:-outline-offset-4 focus-visible:outline-sky-200">
        <X className="size-4" />
      </button>
    </div>
  );
}
