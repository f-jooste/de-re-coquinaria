import { useEffect, useState } from 'react';
import { loadTicks, noTicks, removeTicks, saveTicks, unexpired } from '../lib/ticks';

// The ticks on one Recipe. They start empty, as built, and the stored ones follow in the browser.
export function useTicks(slug: string) {
  const [ticks, setTicks] = useState(noTicks);

  useEffect(() => {
    setTicks(loadTicks(slug));
    const onVisible = () => {
      if (document.visibilityState === 'visible') setTicks(unexpired);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [slug]);

  return {
    isTicked: (key: string) => ticks.keys.includes(key),
    toggle(key: string) {
      const keys = ticks.keys.includes(key) ? ticks.keys.filter((each) => each !== key) : [...ticks.keys, key];
      const next = { keys, changedAt: Date.now() };
      setTicks(next);
      saveTicks(slug, next);
    },
    clear() {
      setTicks(noTicks);
      removeTicks(slug);
    },
  };
}
