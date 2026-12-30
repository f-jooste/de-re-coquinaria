import type { ReactNode } from 'react';
import ArchivedBadge from './ArchivedBadge';
import DraftBadge from './DraftBadge';
import PhotoTile from './PhotoTile';
import { categoryDisplayName } from '../lib/category-display-name';
import { withBase } from '../lib/base-path';
import { parseRecipeLinks, plainText } from '../lib/recipe-links';
import { parseRecipeLines, parseStepLines } from '../lib/recipe-lines';
import type { Recipe } from '../lib/recipe-source';
import { tickKeys } from '../lib/ticks';
import { useTicks } from './use-ticks';
import './RecipeView.css';

interface Props {
  recipe: Recipe;
  // The Slugs this reader can open; a Recipe Link to any other shows as plain words.
  openable?: readonly string[];
  // Admin controls, shown under the title.
  actions?: ReactNode;
}

// The Recipe page body, from whatever Recipe it is handed: the static build and the browser share it.
export default function RecipeView({ recipe, openable = [], actions }: Props) {
  const breadcrumbCategorySlug = recipe.categories[0];
  const ingredientLines = parseRecipeLines(recipe.ingredients);
  const stepLines = parseStepLines(recipe.steps);
  const ingredientKeys = tickKeys('ingredient', recipe.ingredients);
  const stepKeys = tickKeys('step', recipe.steps);
  const ticks = useTicks(recipe.slug);
  const hasTimesOrServings = recipe.prepMinutes !== null || recipe.cookMinutes !== null || recipe.servings !== null;

  const linked = (line: string) =>
    parseRecipeLinks(line).map(({ text, slug }, index) =>
      slug !== null && openable.includes(slug) ? <a key={index} href={withBase(`/recipes/${slug}/`)}>{text}</a> : text,
    );

  // The label is only a bigger tap target: it holds no text, so tapping the line does not tick it.
  const tickBox = (name: string, key: string) => (
    <label className="tick">
      <input type="checkbox" aria-label={name} autoComplete="off" checked={ticks.isTicked(key)} onChange={() => ticks.toggle(key)} />
    </label>
  );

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

          <PhotoTile recipe={recipe} width={1200} className="recipe-photo" />
        </div>

        <hr className="rule" />

        <button type="button" className="btn btn-secondary clear-ticks" onClick={ticks.clear}>Clear ticks</button>

        <div className="split">
          <div>
            <h2 className="recipe-section-title">Ingredients</h2>
            <ul className="ing">
              {ingredientLines.map((line, index) => (
                line.heading ? (
                  <li key={index} className="ing-h">{linked(line.text)}</li>
                ) : (
                  <li key={index} className={ticks.isTicked(ingredientKeys[index]) ? 'ticked' : undefined}>
                    {tickBox(plainText(line.text), ingredientKeys[index])}
                    <span className="line-text">{linked(line.text)}</span>
                  </li>
                )
              ))}
            </ul>
          </div>
          <div>
            <h2 className="recipe-section-title">Steps</h2>
            <ol className="steps">
              {stepLines.map((line, index) => (
                <li
                  key={index}
                  className={line.heading ? 'steps-h' : ticks.isTicked(stepKeys[index]) ? 'ticked' : undefined}
                  value={line.number ?? undefined}
                >
                  {!line.heading && tickBox(plainText(line.text), stepKeys[index])}
                  <span className={line.heading ? undefined : 'line-text'}>{linked(line.text)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {recipe.notes && (
          <div className="recipe-notes">
            <div className="sec-label recipe-notes-label">Notes</div>
            <p className="recipe-notes-text">{linked(recipe.notes)}</p>
          </div>
        )}
      </div>
    </div>
  );
}
