import { describe, expect, it } from 'vitest';
import { InMemoryRecipeStore } from './in-memory-recipe-store';
import { describeRecipeStoreArchive, describeRecipeStoreFeedback, describeRecipeStorePhotos, describeRecipeStoreSave, describeRecipeStoreSession, describeRecipeStoreSetPassword } from './testing/recipe-store-contract';
import { makeRecipe } from './testing/recipe-fixture';

const setUp = async () => {
  const account = { email: 'admin@example.test', password: 'Correct horse 1!' };
  return { store: new InMemoryRecipeStore([account]), ...account };
};

describeRecipeStoreSession('InMemoryRecipeStore', setUp);
describeRecipeStoreSave('InMemoryRecipeStore', setUp);
describeRecipeStoreArchive('InMemoryRecipeStore', setUp);
describeRecipeStoreFeedback('InMemoryRecipeStore', async () => {
  const under = await setUp();
  under.store.canSendFeedback = false;
  return under;
});
describeRecipeStorePhotos('InMemoryRecipeStore', async () => {
  const under = await setUp();
  return {
    ...under,
    listFiles: async () => [...under.store.files.keys()].sort(),
    readFile: async (file) => under.store.files.get(file)!.text(),
  };
});
describeRecipeStoreSetPassword('InMemoryRecipeStore', async () => {
  const under = await setUp();
  return { ...under, issueLink: async () => under.store.issueLink(under.email, 'recovery') };
});

describe('InMemoryRecipeStore: listing', () => {
  it('leaves out Archived Recipes', async () => {
    const { store, email, password } = await setUp();
    store.recipes.push(makeRecipe({ slug: 'gone', archivedAt: '2026-02-01T00:00:00.000Z' }), makeRecipe({ slug: 'here' }));
    await store.logIn(email, password);

    expect((await store.getAllRecipes()).map((r) => r.slug)).toEqual(['here']);
  });
});
