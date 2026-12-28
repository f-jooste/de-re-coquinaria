import { describe, expect, it } from 'vitest';
import type { RecipeStore } from '../recipe-store';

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
