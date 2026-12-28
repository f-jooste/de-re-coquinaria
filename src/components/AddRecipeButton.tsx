import { withBase } from '../lib/base-path';
import type { RecipeStore } from '../lib/recipe-store';
import { getRecipeStore } from '../lib/recipe-store-instance';
import { useLoggedIn } from './use-logged-in';
import './AddRecipeButton.css';

interface Props {
  store?: RecipeStore;
}

// The floating "+", for Admins only.
export default function AddRecipeButton({ store = getRecipeStore() }: Props) {
  if (!useLoggedIn(store)) return null;

  return (
    <a className="add-recipe-button" href={withBase('/add/')} aria-label="Add a Recipe">
      +
    </a>
  );
}
