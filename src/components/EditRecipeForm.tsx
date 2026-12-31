import { useEffect, useState } from 'react';
import { withBase } from '../lib/base-path';
import type { PhotoDecoder } from '../lib/hero-photo';
import { toRecipeForm } from '../lib/recipe-form';
import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import NotFoundCard from './NotFoundCard';
import RecipeForm, { type FormCategory, type SaveAction } from './RecipeForm';
import { useLoggedIn } from './use-logged-in';

interface Props {
  categories: FormCategory[];
  store?: RecipeStore;
  navigate?: (url: string) => void;
  search?: string;
  decodePhoto?: PhotoDecoder;
}

const ACTIONS: Record<Recipe['status'], [SaveAction, SaveAction]> = {
  published: [{ label: 'Save', status: 'published' }, { label: 'Back to Draft', status: 'draft' }],
  // Enter must not publish a Draft.
  draft: [{ label: 'Save draft', status: 'draft' }, { label: 'Publish', status: 'published' }],
};

// Edits the Recipe whose Slug is in the address (?slug=).
export default function EditRecipeForm({ categories, store = getRecipeStore(), navigate, search, decodePhoto }: Props) {
  const loggedIn = useLoggedIn(store);
  // Read once: the form keeps its typed text whatever the session does afterwards.
  const [recipe, setRecipe] = useState<Recipe | null>();
  const [failed, setFailed] = useState(false);
  const loaded = recipe !== undefined;

  useEffect(() => {
    if (!loggedIn || loaded) return;
    let active = true;
    const slug = new URLSearchParams(search ?? window.location.search).get('slug');
    (slug ? store.getRecipeBySlug(slug) : Promise.resolve(null)).then(
      (current) => {
        if (active) setRecipe(current);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [store, loggedIn, loaded, search]);

  const loggedOut = (
    <p>
      <a href={withBase('/login/')}>Log in</a> to edit a Recipe.
    </p>
  );

  if (recipe === null) return <NotFoundCard />;
  if (recipe === undefined) {
    if (loggedIn === false) return loggedOut;
    if (failed) return <p className="err" role="alert">Could not load the Recipe. Check your connection and reload.</p>;
    return null;
  }

  return (
    <RecipeForm
      categories={categories}
      initial={toRecipeForm(recipe)}
      actions={ACTIONS[recipe.status]}
      save={(changed, photo) => store.update(recipe.slug, changed, photo)}
      loadLinkable={async () => (await store.getAllRecipes()).filter((other) => other.slug !== recipe.slug)}
      editing={recipe}
      loadOriginal={(path) => store.getOriginalPhoto(path)}
      decodePhoto={decodePhoto}
      loggedIn={loggedIn}
      loggedOut={loggedOut}
      navigate={navigate}
    />
  );
}
