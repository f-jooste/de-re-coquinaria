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
    store.getRecipeBySlug(slug).then(
      (recipe) => {
        if (!active) return;
        setLive(recipe);
        document.title = `${recipe ? recipe.title : 'Page not found'} · De Re Coquinaria`;
      },
      () => {},
    );
    return () => {
      active = false;
      document.title = builtTitle;
      setLive(undefined);
    };
  }, [store, loggedIn, slug]);

  return live;
}
