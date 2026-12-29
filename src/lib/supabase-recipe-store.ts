import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabase-client';
import { sortNewestFirst } from './recipe-filtering';
import { recipeSlug } from './recipe-slug';
import { RECIPE_COLUMNS, toRecipe, type RecipeRow } from './supabase-recipe-row';
import type { Recipe } from './recipe-source';
import type { LogInResult, NewRecipe, RecipeStore, SaveResult } from './recipe-store';

// The session lives in the client's storage (localStorage in a browser), so it survives restarts.
export class SupabaseRecipeStore implements RecipeStore {
  constructor(private readonly client: SupabaseClient = supabase) {}

  async logIn(email: string, password: string): Promise<LogInResult> {
    try {
      const { error } = await this.client.auth.signInWithPassword({ email, password });
      if (!error) return 'ok';
      return error.code === 'invalid_credentials' ? 'wrong-credentials' : 'unavailable';
    } catch {
      // auth-js rethrows non-auth errors, such as a failed storage write.
      return 'unavailable';
    }
  }

  async logOut(): Promise<void> {
    // 'local', not the default 'global': logging out a shared device must not log out the Admin's own phone.
    const { error } = await this.client.auth.signOut({ scope: 'local' });
    if (error) throw new Error(`Supabase: failed to log out: ${error.message}`);
  }

  async isLoggedIn(): Promise<boolean> {
    const { data } = await this.client.auth.getSession();
    return data.session !== null;
  }

  onSessionChange(listener: (loggedIn: boolean) => void): () => void {
    const { data } = this.client.auth.onAuthStateChange((_event, session) => listener(session !== null));
    return () => data.subscription.unsubscribe();
  }

  async getRecipeBySlug(slug: string): Promise<Recipe | null> {
    const { data, error } = await this.client
      .from('recipes')
      .select(RECIPE_COLUMNS)
      .eq('slug', slug)
      .maybeSingle()
      .overrideTypes<RecipeRow, { merge: false }>();
    if (error) throw new Error(`Supabase: failed to read Recipe: ${error.message}`);
    return data ? toRecipe(data) : null;
  }

  async getAllRecipes(): Promise<Recipe[]> {
    const { data, error } = await this.client
      .from('recipes')
      .select(RECIPE_COLUMNS)
      .is('archived_at', null)
      .overrideTypes<RecipeRow[], { merge: false }>();
    if (error) throw new Error(`Supabase: failed to read Recipes: ${error.message}`);
    return sortNewestFirst(data.map(toRecipe));
  }

  async save(recipe: NewRecipe): Promise<SaveResult> {
    return this.write('save_recipe', { recipe: { ...toPayload(recipe), slug: recipeSlug(recipe.title) } });
  }

  async update(slug: string, recipe: NewRecipe): Promise<SaveResult> {
    return this.write('update_recipe', { target_slug: slug, recipe: toPayload(recipe) });
  }

  async getArchivedRecipes(): Promise<Recipe[]> {
    const { data, error } = await this.client
      .from('recipes')
      .select(RECIPE_COLUMNS)
      .not('archived_at', 'is', null)
      .overrideTypes<RecipeRow[], { merge: false }>();
    if (error) throw new Error(`Supabase: failed to read Archived Recipes: ${error.message}`);
    return sortNewestFirst(data.map(toRecipe));
  }

  // Row-level security lets an anonymous update or delete match no rows, so count what changed.
  async archive(slug: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('recipes')
      .update({ archived_at: new Date().toISOString() })
      .eq('slug', slug)
      .is('archived_at', null)
      .select('slug');
    return !error && data.length > 0;
  }

  async restore(slug: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('recipes')
      .update({ archived_at: null })
      .eq('slug', slug)
      .not('archived_at', 'is', null)
      .select('slug');
    return !error && data.length > 0;
  }

  // Categories and Tag links go with it, by cascade.
  async deleteForever(slug: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('recipes')
      .delete()
      .eq('slug', slug)
      .not('archived_at', 'is', null)
      .select('slug');
    return !error && data.length > 0;
  }

  // Both database functions answer with the Recipe's Slug.
  private async write(fn: string, args: object): Promise<SaveResult> {
    const { data, error } = await this.client.rpc(fn, args);
    return error ? { ok: false } : { ok: true, slug: data as string };
  }
}

const toPayload = (recipe: NewRecipe) => ({
  title: recipe.title,
  ingredients: recipe.ingredients,
  steps: recipe.steps,
  categories: recipe.categories,
  tags: recipe.tags,
  prep_minutes: recipe.prepMinutes,
  cook_minutes: recipe.cookMinutes,
  servings: recipe.servings,
  notes: recipe.notes,
  status: recipe.status,
});
