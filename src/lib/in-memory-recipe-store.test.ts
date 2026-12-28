import { InMemoryRecipeStore } from './in-memory-recipe-store';
import { describeRecipeStoreSession } from './testing/recipe-store-contract';

describeRecipeStoreSession('InMemoryRecipeStore', async () => {
  const account = { email: 'admin@example.test', password: 'correct horse' };
  return { store: new InMemoryRecipeStore([account]), ...account };
});
