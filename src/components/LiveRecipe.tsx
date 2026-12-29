import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import EditRecipeButton from './EditRecipeButton';
import NotFoundCard from './NotFoundCard';
import RecipeView from './RecipeView';
import { useLiveRecipe } from './use-live-recipe';

interface Props {
  recipe: Recipe;
  store?: RecipeStore;
}

// The Live View of a built Recipe page.
export default function LiveRecipe({ recipe, store = getRecipeStore() }: Props) {
  const live = useLiveRecipe(store, recipe.slug);

  if (live === null) {
    return (
      <div className="wrap not-found-page">
        <NotFoundCard />
      </div>
    );
  }

  return <RecipeView recipe={live ?? recipe} actions={<EditRecipeButton slug={recipe.slug} store={store} />} />;
}
