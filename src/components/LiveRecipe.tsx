import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import NotFoundCard from './NotFoundCard';
import RecipeActions from './RecipeActions';
import RecipeView from './RecipeView';
import { useLiveRecipe } from './use-live-recipe';

interface Props {
  recipe: Recipe;
  store?: RecipeStore;
  navigate?: (url: string) => void;
}

// The Live View of a built Recipe page.
export default function LiveRecipe({ recipe, store = getRecipeStore(), navigate }: Props) {
  const live = useLiveRecipe(store, recipe.slug);

  if (live === null) {
    return (
      <div className="wrap not-found-page">
        <NotFoundCard />
      </div>
    );
  }

  const shown = live ?? recipe;

  return <RecipeView recipe={shown} actions={<RecipeActions recipe={shown} store={store} navigate={navigate} />} />;
}
