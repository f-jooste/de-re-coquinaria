import { describe, expect, it } from 'vitest';
import type { Feedback } from '../feedback';
import type { Recipe } from '../recipe-source';
import type { EmailLink, NewPhoto, NewRecipe, RecipeStore } from '../recipe-store';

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

      expect(await store.getRecipeBySlug(`stew-${run}`)).toMatchObject({
        ...draft, categories: [{ slug: 'dinner', name: 'Dinner' }], slug: `stew-${run}`,
      });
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

      expect(await store.getRecipeBySlug(`pie-${run}`)).toMatchObject({
        ...changed, categories: [{ slug: 'lunch', name: 'Lunch' }], tags: [tag], slug: `pie-${run}`,
      });
      expect(await store.getRecipeBySlug(`tart-${run}`)).toBeNull();
    });

    it('gives Categories their stored names, in curated order whatever order they were picked in', async () => {
      const { store, email, password } = await setUp();
      await store.logIn(email, password);
      const run = crypto.randomUUID().slice(0, 8);
      const slug = `dip-${run}`;
      const categories = async () => (await store.getRecipeBySlug(slug))?.categories;

      await store.save({ ...recipe(`Dip ${run}`), categories: ['snacks-and-sides', 'dinner', 'lunch'] });
      const saved = [
        { slug: 'lunch', name: 'Lunch' },
        { slug: 'dinner', name: 'Dinner' },
        { slug: 'snacks-and-sides', name: 'Snacks & sides' },
      ];
      expect(await categories()).toEqual(saved);
      expect((await store.getAllRecipes()).find((r) => r.slug === slug)?.categories).toEqual(saved);

      await store.update(slug, { ...recipe(`Dip ${run}`), categories: ['snacks-and-sides', 'drinks'] });
      expect(await categories()).toEqual([
        { slug: 'drinks', name: 'Drinks' },
        { slug: 'snacks-and-sides', name: 'Snacks & sides' },
      ]);
    });

    it.each([
      ['an unknown Category', ['dinner', 'no-such']],
      ['no Category', []],
    ])('refuses to save or update with %s, changing nothing', async (_, categories) => {
      const { store, email, password } = await setUp();
      await store.logIn(email, password);
      const run = crypto.randomUUID().slice(0, 8);
      await store.save(recipe(`Roll ${run}`));
      const before = await store.getRecipeBySlug(`roll-${run}`);

      expect(await store.save({ ...recipe(`Wrap ${run}`), categories })).toEqual({ ok: false });
      expect(await store.getRecipeBySlug(`wrap-${run}`)).toBeNull();
      expect(await store.update(`roll-${run}`, { ...recipe(`Roll ${run}`), notes: 'n', categories })).toEqual({ ok: false });
      expect(await store.getRecipeBySlug(`roll-${run}`)).toEqual(before);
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

export interface PhotoStoreUnderTest extends StoreUnderTest {
  // Every stored file, as "bucket/name", and the text of one.
  listFiles: () => Promise<string[]>;
  readFile: (file: string) => Promise<string>;
}

// Hero Photo behaviour every RecipeStore must share.
export function describeRecipeStorePhotos(name: string, setUp: () => Promise<PhotoStoreUnderTest>) {
  describe(`${name}: Hero Photo`, () => {
    const recipe = (title: string): NewRecipe => ({
      title: `${title} ${crypto.randomUUID().slice(0, 8)}`,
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
    const jpeg = (text: string) => new Blob([text], { type: 'image/jpeg' });
    const photo = (label: string): NewPhoto => ({
      large: jpeg(`${label} large`),
      small: jpeg(`${label} small`),
      original: jpeg(`${label} original`),
      crop: { x: 0.125, y: 0, width: 0.75, height: 1 },
    });

    async function loggedIn() {
      const under = await setUp();
      await under.store.logIn(under.email, under.password);
      return under;
    }

    async function savedRecipe({ store }: PhotoStoreUnderTest, draft: NewRecipe, added?: NewPhoto) {
      const result = await store.save(draft, added);
      if (!result.ok) throw new Error('save failed');
      return (await store.getRecipeBySlug(result.slug))!;
    }

    // The Recipe names these three files, and they hold what was given.
    async function expectStored({ readFile }: PhotoStoreUnderTest, stored: Recipe, label: string) {
      expect(stored.hero!.crop).toEqual(photo(label).crop);
      expect(await readFile(`recipe-photos/${stored.hero!.path}-1200.jpg`)).toBe(`${label} large`);
      expect(await readFile(`recipe-photos/${stored.hero!.path}-400.jpg`)).toBe(`${label} small`);
      expect(await readFile(`recipe-originals/${stored.hero!.originalPath}`)).toBe(`${label} original`);
    }

    it('saves a Recipe without a photo', async () => {
      const under = await loggedIn();
      expect(await savedRecipe(under, recipe('Plain'))).toMatchObject({ hero: null });
    });

    it('stores the crops, the original and the crop rectangle, under names never used twice', async () => {
      const under = await loggedIn();

      const first = await savedRecipe(under, recipe('One'), photo('one'));
      const second = await savedRecipe(under, recipe('Two'), photo('two'));

      await expectStored(under, first, 'one');
      await expectStored(under, second, 'two');
      expect(second.hero!.path).not.toBe(first.hero!.path);
      expect(second.hero!.originalPath).not.toBe(first.hero!.originalPath);
    });

    it('adds a photo on update, and keeps it through an update without one', async () => {
      const under = await loggedIn();
      const draft = recipe('Later');
      const { slug } = await savedRecipe(under, draft);

      expect(await under.store.update(slug, draft, photo('added'))).toEqual({ ok: true, slug });
      const added = (await under.store.getRecipeBySlug(slug))!;
      await expectStored(under, added, 'added');

      await under.store.update(slug, { ...draft, notes: 'Changed.' });
      expect(await under.store.getRecipeBySlug(slug)).toMatchObject({
        notes: 'Changed.', hero: added.hero,
      });
    });

    const filesOf = ({ hero }: Recipe) => [
      `recipe-photos/${hero!.path}-1200.jpg`,
      `recipe-photos/${hero!.path}-400.jpg`,
      `recipe-originals/${hero!.originalPath}`,
    ];

    async function expectDeleted({ readFile }: PhotoStoreUnderTest, stored: Recipe) {
      for (const file of filesOf(stored)) await expect(readFile(file)).rejects.toThrow();
    }

    it('replaces a photo, deleting the old files', async () => {
      const under = await loggedIn();
      const draft = recipe('Swap');
      const old = await savedRecipe(under, draft, photo('old'));

      expect(await under.store.update(old.slug, draft, photo('new'))).toEqual({ ok: true, slug: old.slug });

      await expectStored(under, (await under.store.getRecipeBySlug(old.slug))!, 'new');
      await expectDeleted(under, old);
    });

    it('removes a photo, deleting its files', async () => {
      const under = await loggedIn();
      const draft = recipe('Bare');
      const old = await savedRecipe(under, draft, photo('old'));

      expect(await under.store.update(old.slug, draft, null)).toEqual({ ok: true, slug: old.slug });

      expect(await under.store.getRecipeBySlug(old.slug)).toMatchObject({ hero: null });
      await expectDeleted(under, old);
    });

    it('keeps the old photo and its files when the change cannot be saved', async () => {
      const under = await loggedIn();
      const draft = recipe('Stays');
      const old = await savedRecipe(under, draft, photo('old'));
      await under.store.logOut();

      expect(await under.store.update(old.slug, draft, photo('new'))).toEqual({ ok: false });
      expect(await under.store.update(old.slug, draft, null)).toEqual({ ok: false });

      await under.store.logIn(under.email, under.password);
      await expectStored(under, (await under.store.getRecipeBySlug(old.slug))!, 'old');
    });

    it('keeps the files through archiving and restoring, and deletes them with the Recipe', async () => {
      const under = await loggedIn();
      const old = await savedRecipe(under, recipe('Gone'), photo('old'));

      // Refused, as the Recipe is not Archived.
      await under.store.deleteForever(old.slug);
      await under.store.archive(old.slug);
      await under.store.restore(old.slug);
      await under.store.archive(old.slug);
      await expectStored(under, (await under.store.getRecipeBySlug(old.slug))!, 'old');

      expect(await under.store.deleteForever(old.slug)).toBe(true);
      await expectDeleted(under, old);
    });

    it('leaves no files behind when the Recipe cannot be written', async () => {
      const under = await loggedIn();
      const before = await under.listFiles();

      expect(await under.store.update(`no-such-${crypto.randomUUID()}`, recipe('Lost'), photo('lost'))).toEqual({ ok: false });

      expect(await under.listFiles()).toEqual(before);
    });

    const recrop = (label: string) => ({
      large: jpeg(`${label} large`),
      small: jpeg(`${label} small`),
      crop: { x: 0, y: 0.25, width: 0.5, height: 0.5 },
    });

    it('gives back the original, and throws if it cannot be read', async () => {
      const under = await loggedIn();
      const saved = await savedRecipe(under, recipe('Again'), photo('again'));

      expect(await (await under.store.getOriginalPhoto(saved.hero!.originalPath!)).text()).toBe('again original');
      await expect(under.store.getOriginalPhoto(`${crypto.randomUUID()}.jpg`)).rejects.toThrow();
      await under.store.logOut();
      await expect(under.store.getOriginalPhoto(saved.hero!.originalPath!)).rejects.toThrow();
    });

    it('stores an adjusted crop under new names, keeps the original and deletes the old crops', async () => {
      const under = await loggedIn();
      const draft = recipe('Recrop');
      const before = await savedRecipe(under, draft, photo('first'));

      expect(await under.store.update(before.slug, draft, recrop('second'))).toEqual({ ok: true, slug: before.slug });

      const after = (await under.store.getRecipeBySlug(before.slug))!;
      expect(after.hero!.crop).toEqual(recrop('second').crop);
      expect(after.hero!.path).not.toBe(before.hero!.path);
      expect(after.hero!.originalPath).toBe(before.hero!.originalPath);
      expect(await under.readFile(`recipe-photos/${after.hero!.path}-1200.jpg`)).toBe('second large');
      expect(await under.readFile(`recipe-photos/${after.hero!.path}-400.jpg`)).toBe('second small');
      expect(await under.readFile(`recipe-originals/${after.hero!.originalPath}`)).toBe('first original');
      const files = await under.listFiles();
      for (const width of [1200, 400]) expect(files).not.toContain(`recipe-photos/${before.hero!.path}-${width}.jpg`);
    });

    it('refuses an adjusted crop for a Recipe with no photo, storing nothing', async () => {
      const under = await loggedIn();
      const draft = recipe('Bare');
      const { slug } = await savedRecipe(under, draft);
      const before = await under.listFiles();

      expect(await under.store.update(slug, draft, recrop('lost'))).toEqual({ ok: false });

      expect(await under.listFiles()).toEqual(before);
    });

    it('stores nothing when logged out', async () => {
      const under = await setUp();
      const before = await under.listFiles();

      expect(await under.store.save(recipe('Nobody'), photo('nobody'))).toEqual({ ok: false });

      expect(await under.listFiles()).toEqual(before);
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

// Sending Feedback; every RecipeStore must share this. `setUp` gives a store that cannot reach GitHub.
export function describeRecipeStoreFeedback(name: string, setUp: () => Promise<StoreUnderTest>) {
  describe(`${name}: Feedback`, () => {
    const feedback: Feedback = {
      type: 'bug',
      areas: ['Recipes', 'Other'],
      title: 'Steps are cut off',
      wanted: 'See every step.',
      context: 'Cooking from my phone.',
    };

    it('answers false when logged out', async () => {
      const { store } = await setUp();
      expect(await store.sendFeedback(feedback)).toBe(false);
    });

    it('answers false when it could not be sent', async () => {
      const { store, email, password } = await setUp();
      await store.logIn(email, password);
      expect(await store.sendFeedback(feedback)).toBe(false);
    });
  });
}
