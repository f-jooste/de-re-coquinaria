import { sortNewestFirst } from './recipe-filtering';
import { recipeSlug } from './recipe-slug';
import type { Recipe, TagWithName } from './recipe-source';
import type { LogInResult, NewRecipe, RecipeStore, SaveResult } from './recipe-store';

export interface AdminAccount {
  email: string;
  password: string;
}

// Test-only RecipeStore, holding its session in memory.
export class InMemoryRecipeStore implements RecipeStore {
  private loggedIn = false;
  private readonly listeners = new Set<(loggedIn: boolean) => void>();

  // Read by tests to see what ended up stored.
  readonly recipes: Recipe[] = [];
  private readonly tagNames = new Map<string, string>();

  constructor(private readonly accounts: readonly AdminAccount[] = []) {}

  async logIn(email: string, password: string): Promise<LogInResult> {
    const known = this.accounts.some((a) => a.email === email && a.password === password);
    if (!known) return 'wrong-credentials';
    this.setLoggedIn(true);
    return 'ok';
  }

  async logOut(): Promise<void> {
    this.setLoggedIn(false);
  }

  async isLoggedIn(): Promise<boolean> {
    return this.loggedIn;
  }

  onSessionChange(listener: (loggedIn: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async getRecipeBySlug(slug: string): Promise<Recipe | null> {
    if (!this.loggedIn) return null;
    return this.recipes.find((recipe) => recipe.slug === slug) ?? null;
  }

  async getAllRecipes(): Promise<Recipe[]> {
    if (!this.loggedIn) return [];
    return sortNewestFirst(this.recipes.filter((recipe) => recipe.archivedAt === null));
  }

  async save(recipe: NewRecipe): Promise<SaveResult> {
    if (!this.loggedIn) return { ok: false };

    const base = recipeSlug(recipe.title);
    let slug = base;
    for (let n = 2; this.recipes.some((r) => r.slug === slug); n++) slug = `${base}-${n}`;

    const tags = this.keepTagNames(recipe.tags);

    const now = new Date().toISOString();
    this.recipes.push({ ...recipe, tags, slug, heroPath: null, archivedAt: null, createdAt: now, updatedAt: now });
    return { ok: true, slug };
  }

  async update(slug: string, recipe: NewRecipe): Promise<SaveResult> {
    const index = this.recipes.findIndex((r) => r.slug === slug);
    if (!this.loggedIn || index < 0) return { ok: false };

    const tags = this.keepTagNames(recipe.tags);
    this.recipes[index] = { ...this.recipes[index], ...recipe, tags, updatedAt: new Date().toISOString() };
    return { ok: true, slug };
  }

  async getArchivedRecipes(): Promise<Recipe[]> {
    if (!this.loggedIn) return [];
    return sortNewestFirst(this.recipes.filter((recipe) => recipe.archivedAt !== null));
  }

  async archive(slug: string): Promise<boolean> {
    const index = this.changeableIndex(slug, false);
    if (index < 0) return false;
    this.recipes[index] = { ...this.recipes[index], archivedAt: new Date().toISOString() };
    return true;
  }

  async restore(slug: string): Promise<boolean> {
    const index = this.changeableIndex(slug, true);
    if (index < 0) return false;
    this.recipes[index] = { ...this.recipes[index], archivedAt: null };
    return true;
  }

  async deleteForever(slug: string): Promise<boolean> {
    const index = this.changeableIndex(slug, true);
    if (index < 0) return false;
    this.recipes.splice(index, 1);
    return true;
  }

  // Where the Recipe to change is; -1 if logged out, or none at this Slug is in that state.
  private changeableIndex(slug: string, archived: boolean): number {
    if (!this.loggedIn) return -1;
    return this.recipes.findIndex((r) => r.slug === slug && (r.archivedAt !== null) === archived);
  }

  // An existing Tag keeps its stored name.
  private keepTagNames(tags: TagWithName[]): TagWithName[] {
    return tags.map((tag) => {
      const name = this.tagNames.get(tag.slug) ?? tag.name;
      this.tagNames.set(tag.slug, name);
      return { slug: tag.slug, name };
    });
  }

  private setLoggedIn(loggedIn: boolean): void {
    this.loggedIn = loggedIn;
    this.listeners.forEach((listener) => listener(loggedIn));
  }
}
