import { withBase } from './base-path';
import type { Recipe, RecipeSource } from './recipe-source';

// The Slug of the Recipe page at a browser path, or null if the path is not a Recipe page's.
export function recipeSlugFromPath(pathname: string): string | null {
  const prefix = withBase('/recipes/');
  if (!pathname.startsWith(prefix)) return null;
  const encoded = pathname.slice(prefix.length).match(/^([^/]+)\/?$/)?.[1];
  if (encoded === undefined) return null;
  // Slugs keep non-ASCII letters, which the browser reports percent-encoded.
  try {
    return decodeURIComponent(encoded);
  } catch {
    return null;
  }
}

export interface RecipeRoute {
  params: { slug: string };
  // openable: the Slugs a Visitor can open, for the Recipe Links.
  props: { recipe: Recipe; openable: string[] };
}

// Builds the Recipe page's static path list from any RecipeSource — the seam tests substitute an in-memory implementation into.
export function buildRecipeRoutes(source: RecipeSource): RecipeRoute[] {
  const recipes = source.getAllRecipes();
  const openable = recipes.map((recipe) => recipe.slug);
  return recipes.map((recipe) => ({
    params: { slug: recipe.slug },
    props: { recipe, openable },
  }));
}
