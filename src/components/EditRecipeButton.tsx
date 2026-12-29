import { withBase } from '../lib/base-path';
import type { RecipeStore } from '../lib/recipe-store';
import { useLoggedIn } from './use-logged-in';
import './EditRecipeButton.css';

interface Props {
  slug: string;
  store: RecipeStore;
}

// Opens the edit form, for Admins only.
export default function EditRecipeButton({ slug, store }: Props) {
  if (!useLoggedIn(store)) return null;

  return (
    <a className="btn btn-secondary edit-recipe-button" href={withBase(`/edit/?slug=${encodeURIComponent(slug)}`)}>
      Edit
    </a>
  );
}
