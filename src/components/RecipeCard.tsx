import DraftBadge from './DraftBadge';
import { withBase } from '../lib/base-path';
import { placeholderTile } from '../lib/placeholder-tile';
import { recipeMetaLine } from '../lib/recipe-meta';
import { categoryDisplayName } from '../lib/category-display-name';
import type { Recipe } from '../lib/recipe-source';
import './RecipeCard.css';

interface Props {
  recipe: Recipe;
  // Shown where a listing crosses Categories (Tag page, All recipes).
  showCategories?: boolean;
}

export default function RecipeCard({ recipe, showCategories = false }: Props) {
  const tile = placeholderTile(recipe.title);
  const meta = recipeMetaLine(recipe);
  const tagSlugs = recipe.tags.map((tag) => tag.slug).join(' ');
  const categoryNames = showCategories ? recipe.categories.map(categoryDisplayName).join(' · ') : null;

  return (
    <a className="card" href={withBase(`/recipes/${recipe.slug}/`)} data-tags={tagSlugs}>
      <div className="card-photo" style={{ background: tile.bg, color: tile.fg }}>{tile.initial}</div>
      <div className="card-body">
        <div className="card-title">{recipe.title}</div>
        {recipe.status === 'draft' && <DraftBadge />}
        {categoryNames && <div className="hint">{categoryNames}</div>}
        {meta && <div className="hint">{meta}</div>}
        {recipe.tags.length > 0 && (
          <div className="card-tags">
            {recipe.tags.map((tag) => <span key={tag.slug} className="chip">{tag.name}</span>)}
          </div>
        )}
      </div>
    </a>
  );
}
