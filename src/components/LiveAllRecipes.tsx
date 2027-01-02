import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import AllRecipesView from './AllRecipesView';
import { useAdminRead } from './use-admin-read';

interface Props {
  recipes: Recipe[];
  store?: RecipeStore;
}

const readAll = (store: RecipeStore) => store.getAllRecipes();

// The Live View of All recipes: the built list until an Admin's current one has been read.
export default function LiveAllRecipes({ recipes, store = getRecipeStore() }: Props) {
  const { value: live, failed } = useAdminRead(store, readAll);

  const error = failed ? 'Could not load the latest Recipes. This list may be out of date: check your connection and reload.' : undefined;

  return <AllRecipesView recipes={live ?? recipes} error={error} />;
}
