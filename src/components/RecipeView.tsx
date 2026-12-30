import type { ReactNode } from 'react';
import ArchivedBadge from './ArchivedBadge';
import DraftBadge from './DraftBadge';
import { categoryDisplayName } from '../lib/category-display-name';
import { withBase } from '../lib/base-path';
import { placeholderTile } from '../lib/placeholder-tile';
import { parseRecipeLines, parseStepLines } from '../lib/recipe-lines';
import type { Recipe } from '../lib/recipe-source';
import './RecipeView.css';

interface Props {
  recipe: Recipe;
  // Admin controls, shown under the title.
  actions?: ReactNode;
}

// The Recipe page body, from whatever Recipe it is handed: the static build and the browser share it.
export default function RecipeView({ recipe, actions }: Props) {
  const breadcrumbCategorySlug = recipe.categories[0];
  const tile = placeholderTile(recipe.title);
  const ingredientLines = parseRecipeLines(recipe.ingredients);
  const stepLines = parseStepLines(recipe.steps);
  const hasTimesOrServings = recipe.prepMinutes !== null || recipe.cookMinutes !== null || recipe.servings !== null;

  return (
    <div className="wrap recipe-page">
      <div className="recipe-body">
        <div className="hero-recipe">
          <div className="recipe-header">
            <nav aria-label="Breadcrumb" className="hint">
              <a href={withBase('/')}>Home</a>
              {breadcrumbCategorySlug && (
                <>
                  {' / '}
                  <a href={withBase(`/categories/${breadcrumbCategorySlug}/`)}>{categoryDisplayName(breadcrumbCategorySlug)}</a>
                </>
              )}
              {' / '}{recipe.title}
            </nav>
            <h1 className="recipe-title">{recipe.title}</h1>
            {recipe.status === 'draft' && <DraftBadge />}
            {recipe.archivedAt !== null && <ArchivedBadge />}
            {actions}

            {hasTimesOrServings && (
              <div className="recipe-meta">
                {recipe.prepMinutes !== null && (
                  <div><span className="hint">Prep</span> <strong>{`${recipe.prepMinutes} min`}</strong></div>
                )}
                {recipe.cookMinutes !== null && (
                  <div><span className="hint">Cook</span> <strong>{`${recipe.cookMinutes} min`}</strong></div>
                )}
                {recipe.servings !== null && (
                  <div><span className="hint">Serves</span> <strong>{recipe.servings}</strong></div>
                )}
              </div>
            )}

            <div className="recipe-taxonomy">
              <span className="hint recipe-taxonomy-label">Category</span>
              {recipe.categories.map((slug) => (
                <a key={slug} className="chip chip-lg" href={withBase(`/categories/${slug}/`)}>{categoryDisplayName(slug)}</a>
              ))}
              {recipe.tags.length > 0 && (
                <>
                  <span className="hint recipe-taxonomy-label recipe-taxonomy-label-tags">Tags</span>
                  {recipe.tags.map((tag) => (
                    <a key={tag.slug} className="chip chip-lg" href={withBase(`/tags/${tag.slug}/`)}>{tag.name}</a>
                  ))}
                </>
              )}
            </div>
          </div>

          <div className="recipe-photo" style={{ background: tile.bg, color: tile.fg }}>
            {tile.initial}
          </div>
        </div>

        <hr className="rule" />

        <div className="split">
          <div>
            <h2 className="recipe-section-title">Ingredients</h2>
            <ul className="ing">
              {ingredientLines.map((line, index) => (
                <li key={index} className={line.heading ? 'ing-h' : undefined}>{line.text}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="recipe-section-title">Steps</h2>
            <ol className="steps">
              {stepLines.map((line, index) => (
                <li key={index} className={line.heading ? 'steps-h' : undefined} value={line.number ?? undefined}>
                  <span>{line.text}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {recipe.notes && (
          <div className="recipe-notes">
            <div className="sec-label recipe-notes-label">Notes</div>
            <p className="recipe-notes-text">{recipe.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}
