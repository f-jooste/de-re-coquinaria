import { useEffect, useState } from 'react';
import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { useLoggedIn } from './use-logged-in';

// The Recipe at a Slug as it stands now, for an Admin; null once known not to exist.
// undefined means show what was built: a Visitor, still loading, or a failed read.
export function useLiveRecipe(store: RecipeStore, slug: string | null): Recipe | null | undefined {
  const loggedIn = useLoggedIn(store);
  const [live, setLive] = useState<Recipe | null | undefined>(undefined);

  useEffect(() => {
    if (!loggedIn || slug === null) return;
    let active = true;
    const builtTitle = document.title;
    const read = () =>
      store.getRecipeBySlug(slug).then(
        (recipe) => {
          if (!active) return;
          setLive(recipe);
          document.title = `${recipe ? recipe.title : 'Page not found'} · De Re Coquinaria`;
        },
        () => {},
      );
    // Back can restore this page as it was left, from before a save.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void read();
    };
    void read();
    window.addEventListener('pageshow', onPageShow);
    return () => {
      active = false;
      window.removeEventListener('pageshow', onPageShow);
      document.title = builtTitle;
      setLive(undefined);
    };
  }, [store, loggedIn, slug]);

  return live;
}
