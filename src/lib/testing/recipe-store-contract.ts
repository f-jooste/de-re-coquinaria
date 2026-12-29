import { describe, expect, it } from 'vitest';
import type { EmailLink, NewRecipe, RecipeStore } from '../recipe-store';

export interface StoreUnderTest {
  store: RecipeStore;
  email: string;
  password: string;
}

// Session behaviour every RecipeStore must share; each implementation's suite runs it.
export function describeRecipeStoreSession(name: string, setUp: () => Promise<StoreUnderTest>) {
  describe(`${name}: session`, () => {
    it('starts logged out', async () => {
      const { store } = await setUp();
      expect(await store.isLoggedIn()).toBe(false);
    });

    it('refuses wrong credentials, then accepts the right ones', async () => {
      const { store, email, password } = await setUp();

      expect(await store.logIn(email, `${password}-wrong`)).toBe('wrong-credentials');
      expect(await store.isLoggedIn()).toBe(false);

      expect(await store.logIn(email, password)).toBe('ok');
      expect(await store.isLoggedIn()).toBe(true);
    });

    it('logs out, telling listeners about both changes until they unsubscribe', async () => {
      const { store, email, password } = await setUp();
      const heard: boolean[] = [];
      const unsubscribe = store.onSessionChange((loggedIn) => heard.push(loggedIn));

      await store.logIn(email, password);
      await store.logOut();
      expect(await store.isLoggedIn()).toBe(false);
      // Implementations may also announce the initial state, so compare the changes only.
      expect(heard.slice(heard.indexOf(true))).toEqual([true, false]);

      unsubscribe();
      const count = heard.length;
      await store.logIn(email, password);
      expect(heard).toHaveLength(count);
    });
  });
}

// Saving behaviour every RecipeStore must share. Titles are unique per run, as a database outlives a test.
export function describeRecipeStoreSave(name: string, setUp: () => Promise<StoreUnderTest>) {
  describe(`${name}: save`, () => {
    const recipe = (title: string): NewRecipe => ({
      title,
      ingredients: ['x'],
      steps: ['y'],
      categories: ['dinner'],
      tags: [],
      prepMinutes: null,
      cookMinutes: null,
      servings: null,
      notes: null,
      status: 'published',
    });

    it('derives the Slug from the title, numbering collisions', async () => {
      const { store, email, password } = await setUp();
      await store.logIn(email, password);
      const run = crypto.randomUUID().slice(0, 8);

      for (const suffix of ['', '-2', '-3']) {
        expect(await store.save(recipe(`Soup ${run}`))).toEqual({ ok: true, slug: `soup-${run}${suffix}` });
      }
    });

    it('reads back a saved Recipe by its Slug, Drafts included', async () => {
      const { store, email, password } = await setUp();
      await store.logIn(email, password);
      const run = crypto.randomUUID().slice(0, 8);
      const draft: NewRecipe = { ...recipe(`Stew ${run}`), status: 'draft', tags: [{ slug: `t-${run}`, name: `T ${run}` }] };
      await store.save(draft);

      expect(await store.getRecipeBySlug(`stew-${run}`)).toMatchObject({ ...draft, slug: `stew-${run}` });
      expect(await store.getRecipeBySlug(`no-such-${run}`)).toBeNull();
    });

    it('lists every Recipe newest first, Drafts included', async () => {
      const { store, email, password } = await setUp();
      await store.logIn(email, password);
      const run = crypto.randomUUID().slice(0, 8);
      await store.save({ ...recipe(`Older ${run}`), status: 'draft' });
      // Creation timestamps order the list, so keep them apart.
      await new Promise((resolve) => setTimeout(resolve, 5));
      await store.save(recipe(`Newer ${run}`));

      const mine = (await store.getAllRecipes()).filter((r) => r.slug.endsWith(run));
      expect(mine.map((r) => [r.slug, r.status])).toEqual([
        [`newer-${run}`, 'published'],
        [`older-${run}`, 'draft'],
      ]);
    });

    it('updates every field, keeping the Slug when renamed and an existing Tag name', async () => {
      const { store, email, password } = await setUp();
      await store.logIn(email, password);
      const run = crypto.randomUUID().slice(0, 8);
      const tag = { slug: `u-${run}`, name: `U ${run}` };
      await store.save({ ...recipe(`Pie ${run}`), tags: [tag] });

      const changed: NewRecipe = {
        title: `Tart ${run}`,
        ingredients: ['a', 'b'],
        steps: ['c', 'd'],
        categories: ['lunch'],
        tags: [{ slug: tag.slug, name: 'Renamed' }],
        prepMinutes: 1,
        cookMinutes: 2,
        servings: 3,
        notes: 'n',
        status: 'draft',
      };
      expect(await store.update(`pie-${run}`, changed)).toEqual({ ok: true, slug: `pie-${run}` });

      expect(await store.getRecipeBySlug(`pie-${run}`)).toMatchObject({ ...changed, tags: [tag], slug: `pie-${run}` });
      expect(await store.getRecipeBySlug(`tart-${run}`)).toBeNull();
    });

    it('refuses to update a Recipe that does not exist, or when logged out', async () => {
      const { store, email, password } = await setUp();
      await store.logIn(email, password);
      const run = crypto.randomUUID().slice(0, 8);
      await store.save(recipe(`Bun ${run}`));

      expect(await store.update(`no-such-${run}`, recipe('x'))).toEqual({ ok: false });
      await store.logOut();
      expect(await store.update(`bun-${run}`, recipe('x'))).toEqual({ ok: false });
    });

    it('refuses to save when logged out', async () => {
      const { store } = await setUp();
      expect(await store.save(recipe('Nobody'))).toEqual({ ok: false });
    });
  });
}

// Archiving behaviour every RecipeStore must share.
export function describeRecipeStoreArchive(name: string, setUp: () => Promise<StoreUnderTest>) {
  describe(`${name}: archive`, () => {
    // A logged-in store holding one Recipe, and its Slug.
    async function withRecipe(status: NewRecipe['status'] = 'published') {
      const { store, email, password } = await setUp();
      await store.logIn(email, password);
      const saved = await store.save({
        title: `Flan ${crypto.randomUUID().slice(0, 8)}`,
        ingredients: ['x'],
        steps: ['y'],
        categories: ['dinner'],
        tags: [],
        prepMinutes: null,
        cookMinutes: null,
        servings: null,
        notes: null,
        status,
      });
      if (!saved.ok) throw new Error('save failed');
      return { store, email, password, slug: saved.slug };
    }

    const slugs = async (read: Promise<{ slug: string }[]>) => (await read).map((r) => r.slug);

    it.each(['draft', 'published'] as const)('moves a %s Recipe to the Archived list and back', async (status) => {
      const { store, slug } = await withRecipe(status);
      expect(await slugs(store.getArchivedRecipes())).not.toContain(slug);

      expect(await store.archive(slug)).toBe(true);
      expect(await slugs(store.getAllRecipes())).not.toContain(slug);
      expect(await slugs(store.getArchivedRecipes())).toContain(slug);
      expect((await store.getRecipeBySlug(slug))?.archivedAt).not.toBeNull();

      expect(await store.restore(slug)).toBe(true);
      expect(await slugs(store.getArchivedRecipes())).not.toContain(slug);
      expect(await slugs(store.getAllRecipes())).toContain(slug);
      expect(await store.getRecipeBySlug(slug)).toMatchObject({ status, archivedAt: null });
    });

    it('deletes an Archived Recipe forever, but never one that is not Archived', async () => {
      const { store, slug } = await withRecipe();

      expect(await store.deleteForever(slug)).toBe(false);
      expect(await store.getRecipeBySlug(slug)).not.toBeNull();

      await store.archive(slug);
      expect(await store.deleteForever(slug)).toBe(true);
      expect(await store.getRecipeBySlug(slug)).toBeNull();
      expect(await slugs(store.getArchivedRecipes())).not.toContain(slug);
    });

    it('refuses when logged out', async () => {
      const { store, email, password, slug } = await withRecipe();

      await store.logOut();
      expect(await store.archive(slug)).toBe(false);
      await store.logIn(email, password);
      expect((await store.getRecipeBySlug(slug))?.archivedAt).toBeNull();

      await store.archive(slug);
      await store.logOut();
      expect(await store.restore(slug)).toBe(false);
      expect(await store.deleteForever(slug)).toBe(false);
      await store.logIn(email, password);
      expect((await store.getRecipeBySlug(slug))?.archivedAt).not.toBeNull();
    });
  });
}

// Setting a password from an emailed link; every RecipeStore must share this.
export function describeRecipeStoreSetPassword(
  name: string,
  setUp: () => Promise<StoreUnderTest & { issueLink: () => Promise<EmailLink> }>,
) {
  describe(`${name}: set password`, () => {
    const NEW_PASSWORD = 'Brand-new passw0rd!';

    it('logs in, after which only the new password works', async () => {
      const { store, email, password, issueLink } = await setUp();

      expect(await store.setPassword(await issueLink(), NEW_PASSWORD)).toBe('saved');
      expect(await store.isLoggedIn()).toBe(true);

      await store.logOut();
      expect(await store.logIn(email, password)).toBe('wrong-credentials');
      expect(await store.logIn(email, NEW_PASSWORD)).toBe('ok');
    });

    it('refuses a used link, and one that never existed', async () => {
      const { store, issueLink } = await setUp();
      const link = await issueLink();
      await store.setPassword(link, NEW_PASSWORD);
      await store.logOut();

      expect(await store.setPassword(link, 'Another passw0rd!')).toBe('invalid-link');
      expect(await store.setPassword({ tokenHash: 'nonsense', type: 'recovery' }, NEW_PASSWORD)).toBe('invalid-link');
      expect(await store.isLoggedIn()).toBe(false);
    });

    it('takes a corrected password on the same link, logging no one in until one is saved', async () => {
      const { store, password, issueLink } = await setUp();
      const link = await issueLink();

      expect(await store.setPassword(link, 'weak')).toBe('weak-password');
      expect(await store.setPassword(link, password)).toBe('same-password');
      expect(await store.isLoggedIn()).toBe(false);
      expect(await store.setPassword(link, NEW_PASSWORD)).toBe('saved');
      expect(await store.isLoggedIn()).toBe(true);
    });
  });
}
