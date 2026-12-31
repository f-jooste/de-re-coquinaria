import { isAuthRetryableFetchError, isAuthSessionMissingError, type SupabaseClient } from '@supabase/supabase-js';
import type { Feedback } from './feedback';
import { createLinkClient, supabase } from './supabase-client';
import { sortNewestFirst } from './recipe-filtering';
import { recipeSlug } from './recipe-slug';
import { ORIGINAL_BUCKET, photoUpload, unusedFiles, type PhotoFile, type PhotoPaths } from './photo-files';
import { RECIPE_COLUMNS, toRecipe, type RecipeRow } from './supabase-recipe-row';
import type { Recipe } from './recipe-source';
import type {
  CroppedPhoto, EmailLink, LogInResult, NewPhoto, NewRecipe, RecipeStore, RequestPasswordResetResult, SaveResult, SetPasswordResult,
} from './recipe-store';

// The session lives in the client's storage (localStorage in a browser), so it survives restarts.
export class SupabaseRecipeStore implements RecipeStore {
  // The link whose token is used up but which has not yet logged this device in.
  // `sent` is a password that may already be in place.
  private exchange: { tokenHash: string; client: SupabaseClient; sent: string | null } | null = null;

  // By Slug: the photos a Recipe named before a write whose answer was lost. It may have landed, so that a
  // retry no longer finds them on the row; their files are deleted once a later write is known to have landed.
  private readonly unconfirmed = new Map<string, Array<PhotoPaths | null>>();

  constructor(
    private readonly client: SupabaseClient = supabase,
    private readonly newLinkClient: () => SupabaseClient = createLinkClient,
  ) {}

  // The link's address is in the email template, so no redirect is passed.
  async requestPasswordReset(email: string): Promise<RequestPasswordResetResult> {
    try {
      const { error } = await this.client.auth.resetPasswordForEmail(email);
      // Only an address with an account can reach the email limit, so it must read as 'sent'.
      return !error || error.code === 'over_email_send_rate_limit' ? 'sent' : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  async setPassword({ tokenHash, type }: EmailLink, password: string): Promise<SetPasswordResult> {
    try {
      if (this.exchange?.tokenHash !== tokenHash) {
        const client = this.newLinkClient();
        const { error } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
        if (error) return error.code === 'otp_expired' ? 'invalid-link' : 'unavailable';
        this.exchange = { tokenHash, client, sent: null };
      }
      const exchange = this.exchange;

      const { error: saveError } = await exchange.client.auth.updateUser({ password });
      // "Same password" is success if it is the one an earlier, interrupted attempt sent.
      if (saveError && !(saveError.code === 'same_password' && exchange.sent === password)) {
        if (saveError.code === 'weak_password') return 'weak-password';
        if (saveError.code === 'same_password') return 'same-password';
        if (isAuthRetryableFetchError(saveError)) exchange.sent = password;
        return this.failedExchange(saveError);
      }
      exchange.sent = password;

      const { data, error: readError } = await exchange.client.auth.getSession();
      if (!data.session) return this.failedExchange(readError);
      const { error } = await this.client.auth.setSession(data.session);
      if (error) return this.failedExchange(error);

      this.exchange = null;
      return 'saved';
    } catch {
      return 'unavailable';
    }
  }

  // A session that has ended cannot be retried, so it is dropped; anything else can.
  private failedExchange(error: (Error & { code?: string }) | null): SetPasswordResult {
    const ended =
      error === null ||
      isAuthSessionMissingError(error) ||
      ['session_not_found', 'session_expired', 'refresh_token_not_found', 'user_not_found'].includes(error.code ?? '');
    if (!ended) return 'unavailable';
    this.exchange = null;
    return 'invalid-link';
  }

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

  async save(recipe: NewRecipe, photo?: NewPhoto): Promise<SaveResult> {
    return this.withPhoto(photo, (hero) =>
      this.write('save_recipe', { recipe: { ...toPayload(recipe), ...hero, slug: recipeSlug(recipe.title) } }),
    );
  }

  async update(slug: string, recipe: NewRecipe, photo?: NewPhoto | CroppedPhoto | null): Promise<SaveResult> {
    let before: HeroColumns | null = null;
    // Looked up first, as the write forgets them.
    if (photo !== undefined) {
      const { data, error } = await this.client
        .from('recipes')
        .select(HERO_PATH_COLUMNS)
        .eq('slug', slug)
        .maybeSingle()
        .overrideTypes<HeroColumns, { merge: false }>();
      if (error) return { ok: false };
      before = data;
    }
    const current = before?.hero_original_path ?? undefined;
    if (photo && !('original' in photo) && !current) return { ok: false };

    let after: HeroColumns = {};
    let lost = false;
    const result = await this.withPhoto(photo, async (hero) => {
      after = hero;
      const written = await this.write('update_recipe', { target_slug: slug, recipe: { ...toPayload(recipe), ...hero } });
      lost = !written.result.ok && !written.refused;
      return written;
    }, current);
    if (before) {
      const replaced = [...(this.unconfirmed.get(slug) ?? []), toPaths(before)];
      if (result.ok) {
        this.unconfirmed.delete(slug);
        await this.removeFiles(replaced.flatMap((paths) => unusedFiles(paths, toPaths(after))));
      } else if (lost) {
        this.unconfirmed.set(slug, replaced);
      }
    }
    return result;
  }

  async getOriginalPhoto(originalPath: string): Promise<Blob> {
    const { data, error } = await this.client.storage.from(ORIGINAL_BUCKET).download(originalPath);
    if (error) throw new Error(`Supabase: failed to read the original photo: ${error.message}`);
    return data;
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
      .select(HERO_PATH_COLUMNS)
      .overrideTypes<HeroColumns[], { merge: false }>();
    if (error || data.length === 0) return false;
    await this.removeFiles(unusedFiles(toPaths(data[0])));
    return true;
  }

  async sendFeedback(feedback: Feedback): Promise<boolean> {
    const { error } = await this.client.rpc('send_feedback', { feedback });
    return !error;
  }

  // Never throws: a file left behind must not fail what has already been done.
  private async removeFiles(files: PhotoFile[]): Promise<void> {
    await Promise.allSettled(files.map(async ({ bucket, name }) => this.client.storage.from(bucket).remove([name])));
  }

  // Uploads the photo's files, then writes the Recipe naming them; removes them again if it was not written.
  private async withPhoto(
    photo: NewPhoto | CroppedPhoto | null | undefined,
    write: (hero: HeroColumns) => Promise<WriteResult>,
    currentOriginal?: string,
  ): Promise<SaveResult> {
    if (photo === undefined) return (await write({})).result;
    // The crop is left out: a JSON null would be stored as one, not as SQL null.
    if (photo === null) return (await write({ hero_path: null, hero_original_path: null })).result;

    const { hero, files } = photoUpload(photo, currentOriginal);
    // All settled before any removal, so none lands after it.
    const uploads = await Promise.allSettled(
      files.map(async ({ bucket, name, blob }) => {
        const { error } = await this.client.storage
          .from(bucket)
          .upload(name, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
        if (error) throw error;
      }),
    );
    if (uploads.some((upload) => upload.status === 'rejected')) {
      await this.removeFiles(files);
      return { ok: false };
    }
    const { result, refused } = await write({
      hero_path: hero.path,
      hero_original_path: hero.originalPath,
      hero_crop: hero.crop,
    });
    if (refused) await this.removeFiles(files);
    return result;
  }

  // Both database functions answer with the Recipe's Slug. `refused` means it was certainly not written:
  // an error without a code is a lost answer, and the write may have happened.
  private async write(fn: string, args: object): Promise<WriteResult> {
    const { data, error } = await this.client.rpc(fn, args);
    return error
      ? { result: { ok: false }, refused: Boolean(error.code) }
      : { result: { ok: true, slug: data as string }, refused: false };
  }
}

type WriteResult = { result: SaveResult; refused: boolean };

const HERO_PATH_COLUMNS = 'hero_path,hero_original_path';

type HeroColumns = Partial<Pick<RecipeRow, 'hero_path' | 'hero_original_path' | 'hero_crop'>>;

const toPaths = ({ hero_path, hero_original_path }: HeroColumns): PhotoPaths | null =>
  hero_path && hero_original_path ? { path: hero_path, originalPath: hero_original_path } : null;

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
