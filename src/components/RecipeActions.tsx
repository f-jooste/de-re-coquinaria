import { useState } from 'react';
import { withBase } from '../lib/base-path';
import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import EditRecipeButton from './EditRecipeButton';
import { useLoggedIn } from './use-logged-in';
import './RecipeActions.css';

interface Props {
  recipe: Recipe;
  store: RecipeStore;
  navigate?: (url: string) => void;
}

const openPage = (url: string) => window.location.assign(url);

// The Admin controls on a Recipe page.
export default function RecipeActions({ recipe, store, navigate = openPage }: Props) {
  const loggedIn = useLoggedIn(store);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!loggedIn) return null;

  async function handleArchive() {
    setBusy(true);
    setFailed(false);
    if (await store.archive(recipe.slug)) navigate(withBase('/archived/'));
    else setFailed(true);
    setBusy(false);
  }

  return (
    <div className="recipe-actions">
      <EditRecipeButton slug={recipe.slug} store={store} />
      {recipe.archivedAt === null && (
        <button type="button" className="btn btn-secondary" onClick={handleArchive} disabled={busy}>
          Archive
        </button>
      )}
      {failed && <span className="err" role="alert">Could not archive the Recipe. Try again.</span>}
    </div>
  );
}
