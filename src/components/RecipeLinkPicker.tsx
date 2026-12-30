import { useEffect, useState } from 'react';
import type { Recipe } from '../lib/recipe-source';
import DraftBadge from './DraftBadge';

export type LoadRecipes = () => Promise<Recipe[]>;

interface Props {
  // The field being written in, as the Admin knows it.
  label: string;
  load: LoadRecipes;
  onPick: (recipe: Recipe) => void;
  onClose: () => void;
}

// The Recipes a Recipe Link can lead to, searchable by title.
export default function RecipeLinkPicker({ label, load, onPick, onClose }: Props) {
  // As it was on opening, so that a re-rendered form does not read again.
  const [loadOnOpen] = useState(() => load);
  const [recipes, setRecipes] = useState<Recipe[]>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    loadOnOpen().then(
      (found) => {
        if (active) setRecipes(found);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [loadOnOpen]);

  const wanted = query.trim().toLowerCase();
  const matches = recipes?.filter((recipe) => recipe.title.toLowerCase().includes(wanted));

  return (
    <div className="link-picker" role="group" aria-label={`Link a Recipe in ${label}`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}>
      <div className="link-picker-head">
        <input type="search" className="input" aria-label="Search Recipes by title" placeholder="Search by title"
          autoFocus value={query} onChange={(event) => setQuery(event.target.value)}
          // Enter here must not save the Recipe.
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }} />
        <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
      </div>
      {failed && <p className="err" role="alert">Could not load Recipes. Check your connection and try again.</p>}
      {!failed && !matches && <p className="hint">Loading Recipes…</p>}
      {matches?.length === 0 && <p className="hint">No Recipes match.</p>}
      {matches && matches.length > 0 && (
        <ul className="link-picker-list">
          {matches.map((recipe) => (
            <li key={recipe.slug}>
              <button type="button" onClick={() => onPick(recipe)}>
                {recipe.title}
                {recipe.status === 'draft' && <DraftBadge />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
