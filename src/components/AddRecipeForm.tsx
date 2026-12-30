import { withBase } from '../lib/base-path';
import type { PhotoDecoder } from '../lib/hero-photo';
import { emptyRecipeForm } from '../lib/recipe-form';
import type { NewPhoto, RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import RecipeForm, { type FormCategory } from './RecipeForm';
import { useLoggedIn } from './use-logged-in';

interface Props {
  categories: FormCategory[];
  store?: RecipeStore;
  navigate?: (url: string) => void;
  decodePhoto?: PhotoDecoder;
}

export default function AddRecipeForm({ categories, store = getRecipeStore(), navigate, decodePhoto }: Props) {
  const loggedIn = useLoggedIn(store);

  return (
    <RecipeForm
      categories={categories}
      initial={emptyRecipeForm}
      actions={[{ label: 'Publish', status: 'published' }, { label: 'Save draft', status: 'draft' }]}
      // With no photo yet there is nothing to re-crop or remove, so a photo here always has its original.
      save={(recipe, photo) => store.save(recipe, (photo ?? undefined) as NewPhoto | undefined)}
      loadLinkable={() => store.getAllRecipes()}
      decodePhoto={decodePhoto}
      loggedIn={loggedIn}
      loggedOut={
        <p>
          <a href={withBase('/login/')}>Log in</a> to add a Recipe.
        </p>
      }
      navigate={navigate}
    />
  );
}
