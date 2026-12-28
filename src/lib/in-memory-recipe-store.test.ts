import { InMemoryRecipeStore } from './in-memory-recipe-store';
import { describeRecipeStoreSave, describeRecipeStoreSession } from './testing/recipe-store-contract';

const setUp = async () => {
  const account = { email: 'admin@example.test', password: 'correct horse' };
  return { store: new InMemoryRecipeStore([account]), ...account };
};

describeRecipeStoreSession('InMemoryRecipeStore', setUp);
describeRecipeStoreSave('InMemoryRecipeStore', setUp);
