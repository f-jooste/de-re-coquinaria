import { useCallback, useEffect, useRef, useState } from 'react';
import type { RecipeStore } from '../lib/recipe-store';
import { useLoggedIn } from './use-logged-in';

// What an Admin reads from the store, kept current; null reads nothing. A Visitor never causes a read.
// `value` is undefined until a read succeeds, and again after log out.
// Pass a stable `read`: a new function resets and reads again.
export function useAdminRead<T>(store: RecipeStore, read: ((store: RecipeStore) => Promise<T>) | null) {
  const loggedIn = useLoggedIn(store);
  const [value, setValue] = useState<T | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const readNow = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (!loggedIn || !read) return;
    let newest = 0;
    const start = () => {
      const number = ++newest;
      return read(store).then(
        (current) => {
          if (number !== newest) return;
          setValue(() => current);
          setFailed(false);
        },
        () => {
          if (number === newest) setFailed(true);
        },
      );
    };
    // Back can restore this page as it was left, from before a change.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void start();
    };
    readNow.current = start;
    void start();
    window.addEventListener('pageshow', onPageShow);
    return () => {
      newest = -1;
      readNow.current = null;
      window.removeEventListener('pageshow', onPageShow);
      setValue(undefined);
      setFailed(false);
    };
  }, [store, loggedIn, read]);

  // Settles once its read has; does nothing when logged out.
  const readAgain = useCallback(async () => {
    await readNow.current?.();
  }, []);

  return { loggedIn, value, failed, readAgain };
}
