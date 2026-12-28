import { SupabaseRecipeStore } from './supabase-recipe-store';
import type { RecipeStore } from './recipe-store';

let cached: RecipeStore | null = null;

// The one place a component may reach for the RecipeStore, so islands share a session and its listeners.
export function getRecipeStore(): RecipeStore {
  cached ??= new SupabaseRecipeStore();
  return cached;
}
