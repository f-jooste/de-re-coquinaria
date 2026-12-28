import RecipeCard from './RecipeCard';
import { withBase } from '../lib/base-path';
import type { Recipe } from '../lib/recipe-source';
import './AllRecipesView.css';

interface Props {
  recipes: Recipe[];
  error?: string;
}

// All recipes, from whatever list it is handed: the static build and the browser share it.
export default function AllRecipesView({ recipes, error }: Props) {
  return (
    <div className="wrap all-recipes-page">
      <nav aria-label="Breadcrumb" className="hint">
        <a href={withBase('/')}>Home</a> / All recipes
      </nav>
      <div className="all-recipes-header">
        <h1 className="all-recipes-title">All recipes</h1>
        <span className="hint">{`${recipes.length} recipes · newest first`}</span>
      </div>

      {error && <p className="err" role="alert">{error}</p>}

      {recipes.length === 0 ? (
        <p className="hint all-recipes-empty">No Recipes here yet — check back soon.</p>
      ) : (
        <div className="g3">
          {recipes.map((recipe) => <RecipeCard key={recipe.slug} recipe={recipe} showCategories />)}
        </div>
      )}
    </div>
  );
}
