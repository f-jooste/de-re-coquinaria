import { RecipeSourceBase } from './recipe-source-base';
import { supabase } from './supabase-client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { RECIPE_COLUMNS, toRecipe, type RecipeRow } from './supabase-recipe-row';
import type { CategoryDefinition, Recipe } from './recipe-source';

interface CategoryRow {
  slug: string;
  name: string;
  sort_order: number;
  tile_bg: string;
}

// Guard: an error or null is a failed read and must abort the build; an empty array is a legitimate empty set.
async function fetchVisibleRecipes(client: SupabaseClient): Promise<Recipe[]> {
  const { data, error } = await client
    .from('recipes')
    .select(RECIPE_COLUMNS)
    .eq('status', 'published')
    .is('archived_at', null)
    .order('created_at', { ascending: false })
    .overrideTypes<RecipeRow[], { merge: false }>();
  if (error) throw new Error(`Supabase: failed to read Recipes: ${error.message}`);
  if (data === null) throw new Error('Supabase: Recipes query returned null');
  return data.map(toRecipe);
}

async function fetchCategories(client: SupabaseClient): Promise<CategoryDefinition[]> {
  const { data, error } = await client
    .from('categories')
    .select('slug,name,sort_order,tile_bg')
    .order('sort_order')
    .overrideTypes<CategoryRow[], { merge: false }>();
  if (error) throw new Error(`Supabase: failed to read Categories: ${error.message}`);
  if (data === null) throw new Error('Supabase: Categories query returned null');
  return data.map((row) => ({ slug: row.slug, name: row.name, order: row.sort_order, tileBg: row.tile_bg }));
}

// Reads every Published, non-Archived Recipe with its Categories and Tags, and the Category set, from Postgres.
export class SupabaseRecipeSource extends RecipeSourceBase {
  private constructor(recipes: Recipe[], categories: CategoryDefinition[]) {
    super(recipes, categories);
  }

  static async create(client: SupabaseClient = supabase): Promise<SupabaseRecipeSource> {
    const [recipes, categories] = await Promise.all([fetchVisibleRecipes(client), fetchCategories(client)]);
    return new SupabaseRecipeSource(recipes, categories);
  }
}
