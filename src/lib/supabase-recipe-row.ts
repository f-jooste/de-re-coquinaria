import type { CropRect } from './photo-crop';
import { tagDisplayName } from './tags';
import type { Recipe } from './recipe-source';

export const RECIPE_COLUMNS =
  'slug,title,ingredients,steps,prep_minutes,cook_minutes,servings,notes,hero_path,hero_original_path,hero_crop,status,archived_at,created_at,updated_at,recipe_categories(categories(slug,name,sort_order)),recipe_tags(tags(slug,name))';

export interface RecipeRow {
  slug: string;
  title: string;
  ingredients: string[];
  steps: string[];
  prep_minutes: number | null;
  cook_minutes: number | null;
  servings: number | null;
  notes: string | null;
  hero_path: string | null;
  hero_original_path: string | null;
  hero_crop: CropRect | null;
  status: 'draft' | 'published';
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  recipe_categories: Array<{ categories: { slug: string; name: string; sort_order: number } }>;
  recipe_tags: Array<{ tags: { slug: string; name: string | null } | null }>;
}

// Maps one Postgres row (with its joined Categories and Tags) to the domain Recipe shape.
// tagDisplayName() is the fallback for a Tag row carrying no stored name.
export function toRecipe(row: RecipeRow): Recipe {
  return {
    slug: row.slug,
    title: row.title,
    ingredients: row.ingredients,
    steps: row.steps,
    prepMinutes: row.prep_minutes,
    cookMinutes: row.cook_minutes,
    servings: row.servings,
    notes: row.notes,
    // The table holds all three or none.
    hero: row.hero_path && row.hero_original_path && row.hero_crop
      ? { path: row.hero_path, originalPath: row.hero_original_path, crop: row.hero_crop }
      : null,
    status: row.status,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    categories: row.recipe_categories
      .map((join) => join.categories)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(({ slug, name }) => ({ slug, name })),
    tags: row.recipe_tags
      .filter((join): join is { tags: { slug: string; name: string | null } } => join.tags !== null)
      .map((join) => ({ slug: join.tags.slug, name: join.tags.name ?? tagDisplayName(join.tags.slug) })),
  };
}

