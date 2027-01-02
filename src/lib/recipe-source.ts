import type { CropRect } from './photo-crop';

// A Tag as rendered: its canonical Slug alongside the display name stored for it.
export interface TagWithName {
  slug: string;
  name: string;
}

// A Category as a Recipe carries it.
export interface CategoryWithName {
  slug: string;
  name: string;
}

// A Recipe's Hero Photo, as stored.
export interface HeroPhoto {
  // The cropped photo's path without its size suffix.
  path: string;
  originalPath: string;
  crop: CropRect;
}

// The domain shape of a Recipe, carrying every field from docs/schema.sql.
export interface Recipe {
  slug: string;
  title: string;
  ingredients: string[];
  steps: string[];
  prepMinutes: number | null;
  cookMinutes: number | null;
  servings: number | null;
  notes: string | null;
  hero: HeroPhoto | null;
  status: 'draft' | 'published';
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  // In curated order; none is the main one.
  categories: CategoryWithName[];
  tags: TagWithName[];
}

// A Category without a live Recipe count: what a RecipeSource is given.
export interface CategoryDefinition {
  slug: string;
  name: string;
  order: number;
  tileBg: string;
}

export interface CategoryWithCount extends CategoryDefinition {
  count: number;
}

// The only thing that knows where Recipes come from; every implementation filters to Published, non-Archived internally.
export interface RecipeSource {
  getAllRecipes(): Recipe[];
  getRecipeBySlug(slug: string): Recipe | undefined;
  getRecipesByCategory(categorySlug: string): Recipe[];
  getRecipesByTag(tagSlug: string): Recipe[];
  getCategoriesWithCounts(): CategoryWithCount[];
}
