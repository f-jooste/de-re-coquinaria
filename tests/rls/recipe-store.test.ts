import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { SupabaseRecipeStore } from '../../src/lib/supabase-recipe-store';
import { describeRecipeStoreArchive, describeRecipeStoreFeedback, describeRecipeStorePhotos, describeRecipeStoreSave, describeRecipeStoreSession, describeRecipeStoreSetPassword } from '../../src/lib/testing/recipe-store-contract';
import type { EmailLink } from '../../src/lib/recipe-store';
import { anonClient, ANON_KEY, API_URL, serviceClient, testPassword } from './harness';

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

const storeOn = (storage: SupportedStorage) => new SupabaseRecipeStore(clientOn(storage), anonClient);

async function createAdmin() {
  const email = `store-${crypto.randomUUID()}@example.test`;
  const password = testPassword();
  const { error } = await serviceClient().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  return { email, password };
}

const setUp = async () => ({ store: storeOn(memoryStorage()), ...(await createAdmin()) });

describeRecipeStoreSession('SupabaseRecipeStore', setUp);
describeRecipeStoreSave('SupabaseRecipeStore', setUp);
describeRecipeStoreArchive('SupabaseRecipeStore', setUp);
// The local database has no GitHub token in Vault, so nothing is ever sent.
describeRecipeStoreFeedback('SupabaseRecipeStore', setUp);
describeRecipeStorePhotos('SupabaseRecipeStore', async () => {
  const under = await setUp();
  return {
    ...under,
    listFiles: async () => {
      const lists = await Promise.all(
        BUCKETS.map(async (bucket) => {
          const { data, error } = await serviceClient().storage.from(bucket).list('', { limit: 1000 });
          if (error) throw error;
          return data.map((file) => `${bucket}/${file.name}`);
        }),
      );
      return lists.flat().sort();
    },
    readFile: async (file) => {
      const [bucket, name] = file.split('/');
      const { data, error } = await serviceClient().storage.from(bucket).download(name);
      if (error) throw error;
      return data.text();
    },
  };
});

const BUCKETS = ['recipe-photos', 'recipe-originals'];

// Made with the admin API, as CI runs local Supabase without its mail catcher.
async function issueLink(email: string, type: EmailLink['type']): Promise<EmailLink> {
  const { data, error } = await serviceClient().auth.admin.generateLink({ type, email });
  if (error) throw error;
  return { tokenHash: data.properties.hashed_token, type };
}

describeRecipeStoreSetPassword('SupabaseRecipeStore', async () => {
  const under = await setUp();
  return { ...under, issueLink: () => issueLink(under.email, 'recovery') };
});

describe('SupabaseRecipeStore: emailed links', () => {
  it('lets an invited person set a password', async () => {
    const email = `invite-${crypto.randomUUID()}@example.test`;
    const password = testPassword();
    const link = await issueLink(email, 'invite');

    expect(await storeOn(memoryStorage()).setPassword(link, password)).toBe('saved');
    expect(await storeOn(memoryStorage()).logIn(email, password)).toBe('ok');
  });

  it('works on a device that did not ask, stays logged in there and ends the other sessions', async () => {
    const { email, password } = await createAdmin();
    const computer = memoryStorage();
    await storeOn(computer).logIn(email, password);
    const phone = memoryStorage();

    expect(await storeOn(phone).setPassword(await issueLink(email, 'recovery'), testPassword())).toBe('saved');

    // Server round trips, not just the stored tokens.
    expect((await clientOn(phone).auth.refreshSession()).error).toBeNull();
    expect((await clientOn(computer).auth.refreshSession()).error).not.toBeNull();
  });

  it('replaces another account already logged in on the device', async () => {
    const other = await createAdmin();
    const { email } = await createAdmin();
    const device = memoryStorage();
    await storeOn(device).logIn(other.email, other.password);

    await storeOn(device).setPassword(await issueLink(email, 'recovery'), testPassword());

    expect((await clientOn(device).auth.getUser()).data.user?.email).toBe(email);
  });
});

// An unknown address only: a known one needs the mail catcher to send to.
describe('SupabaseRecipeStore: requesting a password reset', () => {
  it('answers "sent" for an address with no account', async () => {
    const store = storeOn(memoryStorage());
    expect(await store.requestPasswordReset(`nobody-${crypto.randomUUID()}@example.test`)).toBe('sent');
  });
});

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

describe('SupabaseRecipeStore: connection lost while saving a password', () => {
  // A client whose first request matching `drop` fails, after reaching the server if `delivered`.
  function flakyClient(method: string, delivered: boolean) {
    let drop = true;
    return createClient(API_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          if (!drop || (init?.method ?? 'GET') !== method || !String(input).endsWith('/auth/v1/user')) return fetch(input, init);
          drop = false;
          if (delivered) await fetch(input, init);
          throw new TypeError('connection lost');
        },
      },
    });
  }

  it('saves the password typed on the retry, if it changed after the first was saved', async () => {
    const { email } = await createAdmin();
    // Fails as the new session is being stored on this device.
    const store = new SupabaseRecipeStore(flakyClient('GET', false), anonClient);
    const link = await issueLink(email, 'recovery');
    const second = testPassword();

    expect(await store.setPassword(link, testPassword())).toBe('unavailable');
    expect(await store.setPassword(link, second)).toBe('saved');
    expect(await storeOn(memoryStorage()).logIn(email, second)).toBe('ok');
  });

  it('logs in on retrying a password that was saved although the answer was lost', async () => {
    const { email } = await createAdmin();
    const store = new SupabaseRecipeStore(clientOn(memoryStorage()), () => flakyClient('PUT', true));
    const link = await issueLink(email, 'recovery');
    const password = testPassword();

    expect(await store.setPassword(link, password)).toBe('unavailable');
    expect(await store.setPassword(link, password)).toBe('saved');
    expect(await store.isLoggedIn()).toBe(true);
  });
});
