import { useCallback, useEffect, useState } from 'react';
import { withBase } from '../lib/base-path';
import type { Recipe } from '../lib/recipe-source';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import DraftBadge from './DraftBadge';
import { useLoggedIn } from './use-logged-in';
import './ArchivedRecipes.css';

interface Props {
  store?: RecipeStore;
  confirm?: (message: string) => boolean;
}

const askBrowser = (message: string) => window.confirm(message);

// The Archived list, for Admins only: restore a Recipe or delete it forever.
export default function ArchivedRecipes({ store = getRecipeStore(), confirm = askBrowser }: Props) {
  const loggedIn = useLoggedIn(store);
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const read = useCallback(
    () =>
      store.getArchivedRecipes().then(
        (current) => {
          setRecipes(current);
          setLoadFailed(false);
        },
        () => setLoadFailed(true),
      ),
    [store],
  );

  useEffect(() => {
    if (!loggedIn) return;
    // Back can restore this page as it was left, from before a change.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void read();
    };
    void read();
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      setRecipes(null);
      setError(null);
      setLoadFailed(false);
    };
  }, [loggedIn, read]);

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
    await read();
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
