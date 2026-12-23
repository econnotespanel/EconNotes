import { useEffect, useState } from 'react';
import { journalEvent, readJournal, storageKey, studyDay } from '@/lib/studyDay';

export function useStudyDay(user: string) {
  const snapshot = () => ({ ...readJournal(user), user, day: studyDay() });
  const [value, set] = useState(snapshot);
  useEffect(() => {
    const update = () => set({ ...readJournal(user), user, day: studyDay() });
    const onStore = (e: StorageEvent) => {
      if (!e.key || e.key === storageKey(user)) update();
    };
    const timer = setInterval(() => {
      const day = studyDay();
      set((s) => (s.day === day ? s : { ...s, day }));
    }, 15000);
    window.addEventListener('storage', onStore);
    window.addEventListener(journalEvent, update);
    window.addEventListener('focus', update);
    update();
    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', onStore);
      window.removeEventListener(journalEvent, update);
      window.removeEventListener('focus', update);
    };
  }, [user]);
  return value.user === user ? value : snapshot();
}
