import { useEffect, useState } from 'react';
import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import AllRecipesView from './AllRecipesView';
import { useLoggedIn } from './use-logged-in';

interface Props {
  recipes: Recipe[];
  store?: RecipeStore;
}

// The Live View of All recipes: the built list until an Admin's current one has been read.
export default function LiveAllRecipes({ recipes, store = getRecipeStore() }: Props) {
  const loggedIn = useLoggedIn(store);
  const [live, setLive] = useState<Recipe[] | null>(null);

  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!loggedIn) return;
    let active = true;
    const read = () =>
      store.getAllRecipes().then(
        (current) => {
          if (!active) return;
          setLive(current);
          setFailed(false);
        },
        () => {
          if (active) setFailed(true);
        },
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
      setLive(null);
      setFailed(false);
    };
  }, [store, loggedIn]);

  const error = failed ? 'Could not load the latest Recipes. This list may be out of date: check your connection and reload.' : undefined;

  return <AllRecipesView recipes={live ?? recipes} error={error} />;
}
