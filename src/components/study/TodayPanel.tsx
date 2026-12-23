import { Link } from 'react-router-dom';
import { ArrowRight, CircleDot } from 'lucide-react';
import { tabIcons } from './dayIcons';
import { useStudyDay } from '@/hooks/useStudyDay';
import { dayTabs, nextStudy, tabLink, validNote, type LessonNote } from '@/lib/studyDay';

export default function TodayPanel({
  user,
  notes,
  views,
}: {
  user: string;
  notes: LessonNote[];
  views: { note_id?: string }[];
}) {
  const { day, data, saved } = useStudyDay(user);
  const recent = views.map((v) => notes.find((n) => n.id === v.note_id && validNote(n))).find(Boolean);
  const next = nextStudy(data, day, recent);
  const mistakes = data.answers.filter((a) => a.status === 'wrong').length;
  return (
    <section
      aria-label="Bugün senin için"
      className="overflow-hidden rounded-[20px] border border-primary/20 bg-card shadow-sm"
    >
      <div className="flex flex-col justify-between gap-4 bg-gradient-to-r from-blue-500/[.08] to-transparent p-5 sm:flex-row sm:items-center sm:px-6">
        <div className="min-w-0 space-y-1.5">
          <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-blue-700 dark:text-blue-300">
            <CircleDot className="size-4" />
            Bugün senin için
          </h2>
          <p className="break-words text-xl font-bold leading-tight tracking-tight">{next.title}</p>
          <p className="break-words text-sm text-muted-foreground">{next.info}</p>
        </div>
        <Link
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-3 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
          to={next.path}
        >
          {next.action}
          <ArrowRight className="size-4" />
        </Link>
      </div>
      <div className="grid grid-cols-3 divide-x border-t">
        {dayTabs.map(({ id, label }, i) => {
          const Icon = tabIcons[i];
          return (
            <Link
              key={id}
              to={tabLink(id)}
              className="flex min-w-0 flex-col items-center justify-center gap-1.5 px-1 py-3 text-center text-xs font-semibold transition hover:bg-muted sm:flex-row sm:gap-2 sm:text-sm"
            >
              <Icon className="size-4 shrink-0 text-blue-600 dark:text-blue-300" />
              <span>
                {label}
                {id === 'hatalar' && mistakes > 0 ? ' (' + mistakes + ')' : ''}
              </span>
            </Link>
          );
        })}
      </div>
      {!saved && (
        <p role="status" className="px-4 pb-3 text-xs">
          Tarayıcıya kaydedilemiyor. İlerlemen geçici olabilir.
        </p>
      )}
    </section>
  );
}
