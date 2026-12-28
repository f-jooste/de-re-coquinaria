import { useEffect, useState } from 'react';
import type { RecipeStore } from '../lib/recipe-store';

// null until the stored session has been read (always so in the static build).
export function useLoggedIn(store: RecipeStore): boolean | null {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = store.onSessionChange(setLoggedIn);
    store.isLoggedIn().then((value) => {
      if (active) setLoggedIn(value);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [store]);

  return loggedIn;
}
