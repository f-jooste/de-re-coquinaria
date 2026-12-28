// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import LiveAllRecipes from '../LiveAllRecipes';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import { makeRecipe } from '../../lib/testing/recipe-fixture';

afterEach(cleanup);

const account = { email: 'admin@example.test', password: 'correct horse' };
const built = [makeRecipe({ slug: 'miso-salmon', title: 'Miso salmon' })];

async function makeStore({ admin = true } = {}) {
  const store = new InMemoryRecipeStore([account]);
  store.recipes.push(
    makeRecipe({ slug: 'miso-salmon', title: 'Miso trout' }),
    makeRecipe({ slug: 'lemon-posset', title: 'Lemon posset', status: 'draft' }),
  );
  if (admin) await store.logIn(account.email, account.password);
  return store;
}

// Lets the session and the read resolve before asserting that nothing changed.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)));
const card = (name: RegExp) => screen.queryByRole('link', { name });

describe('LiveAllRecipes', () => {
  it('shows an Admin the current Recipes with Drafts labelled, and the built list after log out', async () => {
    const store = await makeStore();
    render(<LiveAllRecipes recipes={built} store={store} />);
    await settle();

    expect(card(/Miso trout/)?.textContent).not.toContain('Draft');
    expect(card(/Lemon posset/)?.textContent).toContain('Draft');
    expect(screen.queryByText(/^2 recipes/)).not.toBeNull();

    await act(() => store.logOut());
    expect(card(/Miso salmon/)).not.toBeNull();
    expect(card(/Lemon posset/)).toBeNull();
  });

  it('leaves a Visitor the built list, without reading the store', async () => {
    const store = await makeStore({ admin: false });
    const read = vi.spyOn(store, 'getAllRecipes');
    render(<LiveAllRecipes recipes={built} store={store} />);
    await settle();

    expect(card(/Miso salmon/)).not.toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('keeps the built list and says so when the read fails, until a read succeeds', async () => {
    const store = await makeStore();
    const read = store.getAllRecipes.bind(store);
    store.getAllRecipes = async () => Promise.reject(new Error('offline'));
    render(<LiveAllRecipes recipes={built} store={store} />);
    await settle();

    expect(card(/Miso salmon/)).not.toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Could not load the latest Recipes');

    store.getAllRecipes = read;
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
    await settle();

    expect(card(/Miso trout/)).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reads again when the browser restores the page from its back-forward cache', async () => {
    const store = await makeStore();
    render(<LiveAllRecipes recipes={built} store={store} />);
    await settle();

    store.recipes.push(makeRecipe({ slug: 'mango-lassi', title: 'Mango lassi' }));
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
    await settle();

    expect(card(/Mango lassi/)).not.toBeNull();
  });
});
