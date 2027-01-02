import { useEffect, useState } from 'react';
import { withBase } from '../lib/base-path';
import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import DraftBadge from './DraftBadge';
import { useAdminRead } from './use-admin-read';
import './ArchivedRecipes.css';

interface Props {
  store?: RecipeStore;
  confirm?: (message: string) => boolean;
}

const readArchived = (store: RecipeStore) => store.getArchivedRecipes();

const askBrowser = (message: string) => window.confirm(message);

// The Archived list, for Admins only: restore a Recipe or delete it forever.
export default function ArchivedRecipes({ store = getRecipeStore(), confirm = askBrowser }: Props) {
  const { loggedIn, value: recipes, failed: loadFailed, readAgain } = useAdminRead(store, readArchived);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => setError(null), [loggedIn]);

  if (loggedIn === null) return null;
  if (!loggedIn) {
    return (
      <p>
        <a href={withBase('/login/')}>Log in</a> to see Archived Recipes.
      </p>
    );
  }

  async function change(action: Promise<boolean>, failure: string) {
    setBusy(true);
    setError(null);
    if (!(await action)) setError(failure);
    await readAgain();
    setBusy(false);
  }

  const restore = ({ slug, title }: Recipe) => change(store.restore(slug), `Could not restore “${title}”. Try again.`);

  function deleteForever({ slug, title }: Recipe) {
    if (!confirm(`Delete “${title}” forever? This cannot be undone.`)) return;
    void change(store.deleteForever(slug), `Could not delete “${title}”. Try again.`);
  }

  return (
    <>
      {loadFailed && (
        <p className="err" role="alert">Could not load the Archived Recipes. Check your connection and reload.</p>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      {recipes?.length === 0 && <p className="hint">No Archived Recipes.</p>}
      <ul className="archived-list">
        {recipes?.map((recipe) => (
          <li key={recipe.slug} className="archived-item">
            <div className="archived-title">
              <a href={withBase(`/recipes/${recipe.slug}/`)}>{recipe.title}</a>
              {recipe.status === 'draft' && <DraftBadge />}
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => restore(recipe)} disabled={busy}>
              Restore
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => deleteForever(recipe)} disabled={busy}>
              Delete forever
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
