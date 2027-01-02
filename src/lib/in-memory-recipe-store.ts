import type { Feedback } from './feedback';
import { meetsPasswordRules } from './password-rules';
import { ORIGINAL_BUCKET, photoUpload, unusedFiles, type PhotoPaths } from './photo-files';
import { sortNewestFirst } from './recipe-filtering';
import { recipeSlug } from './recipe-slug';
import type { Recipe, TagWithName } from './recipe-source';
import type {
  CroppedPhoto, EmailLink, LogInResult, NewPhoto, NewRecipe, RecipeStore, RequestPasswordResetResult, SaveResult, SetPasswordResult,
} from './recipe-store';
import { findCategories } from './testing/recipe-fixture';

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
  readonly resetRequests: string[] = [];
  readonly feedback: Feedback[] = [];
  // False stands in for a database without a GitHub token.
  canSendFeedback = true;
  // Photo files, keyed "bucket/name".
  readonly files = new Map<string, Blob>();
  private readonly tagNames = new Map<string, string>();

  private readonly accounts: AdminAccount[];
  // Unused links, and the one already exchanged whose password was rejected.
  private readonly links = new Map<string, { email: string; type: EmailLink['type'] }>();
  private exchanged: { tokenHash: string; email: string } | null = null;

  constructor(accounts: readonly AdminAccount[] = []) {
    this.accounts = accounts.map((account) => ({ ...account }));
  }

  // Stands in for the email: an invitation also creates the account, with no password yet.
  issueLink(email: string, type: EmailLink['type']): EmailLink {
    if (type === 'invite') this.accounts.push({ email, password: '' });
    const tokenHash = crypto.randomUUID();
    this.links.set(tokenHash, { email, type });
    return { tokenHash, type };
  }

  async requestPasswordReset(email: string): Promise<RequestPasswordResetResult> {
    this.resetRequests.push(email);
    return 'sent';
  }

  async setPassword({ tokenHash, type }: EmailLink, password: string): Promise<SetPasswordResult> {
    if (this.exchanged?.tokenHash !== tokenHash) {
      const link = this.links.get(tokenHash);
      if (link?.type !== type) return 'invalid-link';
      this.links.delete(tokenHash);
      this.exchanged = { tokenHash, email: link.email };
    }
    const account = this.accounts.find((a) => a.email === this.exchanged?.email);
    if (!account) return 'invalid-link';
    if (!meetsPasswordRules(password)) return 'weak-password';
    if (account.password === password) return 'same-password';

    account.password = password;
    this.exchanged = null;
    this.setLoggedIn(true);
    return 'saved';
  }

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

  async save(recipe: NewRecipe, photo?: NewPhoto): Promise<SaveResult> {
    const categories = findCategories(recipe.categories);
    if (!this.loggedIn || !categories?.length) return { ok: false };

    const base = recipeSlug(recipe.title);
    let slug = base;
    for (let n = 2; this.recipes.some((r) => r.slug === slug); n++) slug = `${base}-${n}`;

    const tags = this.keepTagNames(recipe.tags);

    const now = new Date().toISOString();
    const hero = photo ? this.storePhoto(photo) : null;
    this.recipes.push({ ...recipe, hero, categories, tags, slug, archivedAt: null, createdAt: now, updatedAt: now });
    return { ok: true, slug };
  }

  async update(slug: string, recipe: NewRecipe, photo?: NewPhoto | CroppedPhoto | null): Promise<SaveResult> {
    const index = this.recipes.findIndex((r) => r.slug === slug);
    const categories = findCategories(recipe.categories);
    if (!this.loggedIn || index < 0 || !categories?.length) return { ok: false };
    const old = this.recipes[index];
    if (photo && !('original' in photo) && !old.hero) return { ok: false };

    const tags = this.keepTagNames(recipe.tags);
    const hero = photo ? this.storePhoto(photo, old.hero?.originalPath) : photo === null ? null : old.hero;
    this.recipes[index] = { ...old, ...recipe, hero, categories, tags, updatedAt: new Date().toISOString() };
    this.removeFiles(old.hero, hero);
    return { ok: true, slug };
  }

  async getOriginalPhoto(originalPath: string): Promise<Blob> {
    const file = this.files.get(`${ORIGINAL_BUCKET}/${originalPath}`);
    if (!this.loggedIn || !file) throw new Error('no such original');
    return file;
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
    const [deleted] = this.recipes.splice(index, 1);
    this.removeFiles(deleted.hero);
    return true;
  }

  async sendFeedback(feedback: Feedback): Promise<boolean> {
    if (!this.loggedIn || !this.canSendFeedback) return false;
    this.feedback.push(feedback);
    return true;
  }

  private storePhoto(photo: NewPhoto | CroppedPhoto, currentOriginal?: string) {
    const { hero, files } = photoUpload(photo, currentOriginal);
    for (const { bucket, name, blob } of files) this.files.set(`${bucket}/${name}`, blob);
    return hero;
  }

  private removeFiles(before: PhotoPaths | null, after?: PhotoPaths | null): void {
    for (const { bucket, name } of unusedFiles(before, after)) this.files.delete(`${bucket}/${name}`);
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
