import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { SupabaseRecipeStore } from '../../src/lib/supabase-recipe-store';
import { describeRecipeStoreArchive, describeRecipeStoreSave, describeRecipeStoreSession } from '../../src/lib/testing/recipe-store-contract';
import { ANON_KEY, API_URL, serviceClient } from './harness';

// Stands in for the browser's localStorage: outlives any one client.
function memoryStorage(): SupportedStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

const clientOn = (storage: SupportedStorage) =>
  createClient(API_URL, ANON_KEY, { auth: { storage, autoRefreshToken: false } });

const storeOn = (storage: SupportedStorage) => new SupabaseRecipeStore(clientOn(storage));

async function createAdmin() {
  const email = `store-${crypto.randomUUID()}@example.test`;
  const password = crypto.randomUUID();
  const { error } = await serviceClient().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  return { email, password };
}

const setUp = async () => ({ store: storeOn(memoryStorage()), ...(await createAdmin()) });

describeRecipeStoreSession('SupabaseRecipeStore', setUp);
describeRecipeStoreSave('SupabaseRecipeStore', setUp);
describeRecipeStoreArchive('SupabaseRecipeStore', setUp);

describe('SupabaseRecipeStore: device session', () => {
  it('is still logged in after a restart on the same device', async () => {
    const { email, password } = await createAdmin();
    const device = memoryStorage();
    await storeOn(device).logIn(email, password);

    expect(await storeOn(device).isLoggedIn()).toBe(true);
  });

  it('logging out one device leaves the other logged in after a restart', async () => {
    const { email, password } = await createAdmin();
    const phone = memoryStorage();
    const shared = memoryStorage();
    await storeOn(phone).logIn(email, password);
    const sharedStore = storeOn(shared);
    await sharedStore.logIn(email, password);

    await sharedStore.logOut();

    expect(await storeOn(shared).isLoggedIn()).toBe(false);
    // A server round trip, not just the stored token.
    expect((await clientOn(phone).auth.refreshSession()).error).toBeNull();
  });
});
