import { useEffect, useMemo } from 'react';
import type { RecipeStore } from '../lib/recipe-store';
import { useAdminRead } from './use-admin-read';

async function readOpenable(store: RecipeStore) {
  const lists = await Promise.all([store.getAllRecipes(), store.getArchivedRecipes()]);
  return lists.flat().map((recipe) => recipe.slug);
}

// For an Admin: the Recipe at a Slug as it stands now (null once known not to exist), and the
// Slugs that exist to link to, Drafts and Archived included.
// Each is undefined to show what was built: a Visitor, still loading, or a failed read.
export function useLiveRecipe(store: RecipeStore, slug: string | null) {
  const readRecipe = useMemo(() => (slug === null ? null : (from: RecipeStore) => from.getRecipeBySlug(slug)), [slug]);
  const { value: live } = useAdminRead(store, readRecipe);
  const { value: openable } = useAdminRead(store, slug === null ? null : readOpenable);

  useEffect(() => {
    if (live === undefined) return;
    const builtTitle = document.title;
    document.title = `${live ? live.title : 'Page not found'} · De Re Coquinaria`;
    return () => {
      document.title = builtTitle;
    };
  }, [live]);

  return { live, openable };
}
