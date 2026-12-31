import { useEffect, useState, type ReactNode } from 'react';
import { recipeSlugFromPath } from '../lib/recipe-routes';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import RecipeActions from './RecipeActions';
import RecipeView from './RecipeView';
import { useLiveRecipe } from './use-live-recipe';

interface Props {
  children: ReactNode;
  store?: RecipeStore;
  pathname?: string;
}

// The not-found page, except to an Admin at the address of a Recipe the build has not produced yet.
export default function LiveNotFound({ children, store = getRecipeStore(), pathname }: Props) {
  const [slug, setSlug] = useState<string | null>(null);
  // Read after mounting: the static build has no address to read.
  useEffect(() => setSlug(recipeSlugFromPath(pathname ?? window.location.pathname)), [pathname]);
  const { live, openable } = useLiveRecipe(store, slug);

  if (!live) return children;
  return <RecipeView recipe={live} openable={openable} actions={<RecipeActions recipe={live} store={store} />} />;
}
