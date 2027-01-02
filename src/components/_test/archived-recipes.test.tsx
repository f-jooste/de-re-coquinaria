// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import ArchivedRecipes from '../ArchivedRecipes';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import { makeRecipe } from '../../lib/testing/recipe-fixture';
import { withBase } from '../../lib/base-path';

afterEach(cleanup);

const account = { email: 'admin@example.test', password: 'correct horse' };
const archivedAt = '2026-02-01T00:00:00.000Z';

async function makeStore({ admin = true } = {}) {
  const store = new InMemoryRecipeStore([account]);
  store.recipes.push(
    makeRecipe({ slug: 'lemon-posset', title: 'Lemon posset', status: 'draft', archivedAt }),
    makeRecipe({ slug: 'miso-salmon', title: 'Miso salmon' }),
  );
  if (admin) await store.logIn(account.email, account.password);
  return store;
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)));
const link = (name: string) => screen.queryByRole('link', { name });
const click = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await settle();
};

describe('Archived list', () => {
  it('lists only Archived Recipes, showing the state each will return to', async () => {
    render(<ArchivedRecipes store={await makeStore()} />);
    await settle();

    expect(link('Lemon posset')?.getAttribute('href')).toBe(withBase('/recipes/lemon-posset/'));
    expect(link('Miso salmon')).toBeNull();
    expect(screen.queryByText('Draft')).not.toBeNull();
  });

  it('restores a Recipe with its earlier state', async () => {
    const store = await makeStore();
    render(<ArchivedRecipes store={store} />);
    await settle();
    await click('Restore');

    expect(store.recipes[0]).toMatchObject({ status: 'draft', archivedAt: null });
    expect(link('Lemon posset')).toBeNull();
    expect(screen.queryByText('No Archived Recipes.')).not.toBeNull();
  });

  it('deletes forever only once confirmed', async () => {
    const store = await makeStore();
    const confirm = vi.fn(() => false);
    render(<ArchivedRecipes store={store} confirm={confirm} />);
    await settle();

    await click('Delete forever');
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Lemon posset'));
    expect(store.recipes).toHaveLength(2);

    confirm.mockReturnValue(true);
    await click('Delete forever');
    expect(store.recipes.map((r) => r.slug)).toEqual(['miso-salmon']);
    expect(link('Lemon posset')).toBeNull();
  });

  it('says so and keeps the Recipe listed when a change fails', async () => {
    const store = await makeStore();
    store.restore = async () => false;
    render(<ArchivedRecipes store={store} />);
    await settle();
    await click('Restore');

    expect(screen.getByRole('alert').textContent).toContain('Could not restore');
    expect(link('Lemon posset')).not.toBeNull();
  });

  it('says so when the list cannot be read', async () => {
    const store = await makeStore();
    store.getArchivedRecipes = async () => Promise.reject(new Error('offline'));
    render(<ArchivedRecipes store={store} />);
    await settle();

    expect(screen.getByRole('alert').textContent).toContain('Could not load');
    expect(screen.queryByText('No Archived Recipes.')).toBeNull();
  });

  it('drops the load error once a later read succeeds', async () => {
    const store = await makeStore();
    const read = store.getArchivedRecipes.bind(store);
    store.getArchivedRecipes = async () => Promise.reject(new Error('offline'));
    render(<ArchivedRecipes store={store} />);
    await settle();

    store.getArchivedRecipes = read;
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
    await settle();

    expect(link('Lemon posset')).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not list a restored Recipe again when a read from before it lands last', async () => {
    const store = await makeStore();
    render(<ArchivedRecipes store={store} />);
    await settle();

    const before = await store.getArchivedRecipes();
    let land!: () => void;
    vi.spyOn(store, 'getArchivedRecipes').mockReturnValueOnce(
      new Promise((resolve) => {
        land = () => resolve(before);
      }),
    );
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
    await click('Restore');
    expect(link('Lemon posset')).toBeNull();

    land();
    await settle();
    expect(link('Lemon posset')).toBeNull();
  });

  it('drops a list that lands after log out, and does not show it at the next log in', async () => {
    const store = await makeStore();
    const before = await store.getArchivedRecipes();
    let land!: () => void;
    vi.spyOn(store, 'getArchivedRecipes')
      .mockReturnValueOnce(
        new Promise((resolve) => {
          land = () => resolve(before);
        }),
      )
      .mockReturnValueOnce(new Promise(() => {}));
    render(<ArchivedRecipes store={store} />);
    await settle();

    await act(() => store.logOut());
    land();
    await settle();
    await act(() => store.logIn(account.email, account.password));
    await settle();

    expect(link('Log in')).toBeNull();
    expect(link('Lemon posset')).toBeNull();
  });

  it('asks a Visitor to log in, without reading the store', async () => {
    const store = await makeStore({ admin: false });
    const read = vi.spyOn(store, 'getArchivedRecipes');
    render(<ArchivedRecipes store={store} />);
    await settle();

    expect(link('Log in')).not.toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
});
