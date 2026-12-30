import { useEffect, useState } from 'react';
import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { useLoggedIn } from './use-logged-in';

// For an Admin: the Recipe at a Slug as it stands now (null once known not to exist), and the
// Slugs that exist to link to, Drafts and Archived included.
// Each is undefined to show what was built: a Visitor, still loading, or a failed read.
export function useLiveRecipe(store: RecipeStore, slug: string | null) {
  const loggedIn = useLoggedIn(store);
  const [live, setLive] = useState<Recipe | null | undefined>(undefined);
  const [openable, setOpenable] = useState<string[] | undefined>(undefined);

  useEffect(() => {
    if (!loggedIn || slug === null) return;
    let active = true;
    const builtTitle = document.title;
    const read = () => {
      Promise.all([store.getAllRecipes(), store.getArchivedRecipes()]).then(
        (lists) => {
          if (active) setOpenable(lists.flat().map((recipe) => recipe.slug));
        },
        () => {},
      );
      return store.getRecipeBySlug(slug).then(
        (recipe) => {
          if (!active) return;
          setLive(recipe);
          document.title = `${recipe ? recipe.title : 'Page not found'} · De Re Coquinaria`;
        },
        () => {},
      );
    };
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
      setOpenable(undefined);
    };
  }, [store, loggedIn, slug]);

  return { live, openable };
}
