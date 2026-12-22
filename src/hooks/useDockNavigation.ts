import { useSyncExternalStore } from 'react';
import { isMobileDevice } from '@/lib/pwaInstall';

// iPadOS can identify as a Mac and report a desktop-sized viewport.
// Keep the navigation choice separate from the content grid breakpoints.
function usesDock() {
  return window.innerWidth < 768 || isMobileDevice();
}

function subscribe(notify: () => void) {
  const pointer = window.matchMedia?.('(pointer: coarse)');
  window.addEventListener('resize', notify);
  pointer?.addEventListener?.('change', notify);
  return () => {
    window.removeEventListener('resize', notify);
    pointer?.removeEventListener?.('change', notify);
  };
}

export function useDockNavigation() {
  return useSyncExternalStore(subscribe, usesDock, () => false);
}
