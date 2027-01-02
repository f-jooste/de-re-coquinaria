// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import LiveRecipe from '../LiveRecipe';
import LiveNotFound from '../LiveNotFound';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import { makeRecipe } from '../../lib/testing/recipe-fixture';
import { withBase } from '../../lib/base-path';

afterEach(cleanup);

const account = { email: 'admin@example.test', password: 'correct horse' };
const built = makeRecipe({ slug: 'miso-salmon', title: 'Miso salmon' });
const current = makeRecipe({ slug: 'miso-salmon', title: 'Miso trout', status: 'draft' });

async function makeStore({ admin = true, recipes = [current] } = {}) {
  const store = new InMemoryRecipeStore([account]);
  store.recipes.push(...recipes);
  if (admin) await store.logIn(account.email, account.password);
  return store;
}

// Lets the session and the read resolve before asserting that nothing changed.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)));
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

describe('LiveRecipe, on a built Recipe page', () => {
  it('shows an Admin the current Recipe, and the built one again after log out', async () => {
    const store = await makeStore();
    document.title = 'Miso salmon · De Re Coquinaria';
    render(<LiveRecipe recipe={built} store={store} />);

    await screen.findByRole('heading', { level: 1, name: 'Miso trout' });
    expect(document.title).toBe('Miso trout · De Re Coquinaria');
    expect(screen.queryByText('Draft')).not.toBeNull();

    await act(() => store.logOut());
    expect(heading()).toBe('Miso salmon');
    expect(screen.queryByText('Draft')).toBeNull();
    expect(document.title).toBe('Miso salmon · De Re Coquinaria');
  });

  it('shows an Admin the stored Category names, in the breadcrumb and on the chips', async () => {
    const store = await makeStore({ recipes: [makeRecipe({ ...current, categories: ['snacks-and-sides'] })] });
    render(<LiveRecipe recipe={built} store={store} />);
    expect(await screen.findAllByRole('link', { name: 'Snacks & sides' })).toHaveLength(2);
  });

  it('reads again when Back restores the page', async () => {
    const store = await makeStore();
    render(<LiveRecipe recipe={built} store={store} />);
    await screen.findByRole('heading', { level: 1, name: 'Miso trout' });

    store.recipes[0] = { ...current, title: 'Miso cod' };
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
    await screen.findByRole('heading', { level: 1, name: 'Miso cod' });
  });

  it('leaves a Visitor the built page, without reading the store', async () => {
    const store = await makeStore({ admin: false });
    const read = vi.spyOn(store, 'getRecipeBySlug');
    render(<LiveRecipe recipe={built} store={store} />);
    await settle();

    expect(heading()).toBe('Miso salmon');
    expect(read).not.toHaveBeenCalled();
  });

  it('shows an Admin not-found for a Recipe since deleted', async () => {
    render(<LiveRecipe recipe={built} store={await makeStore({ recipes: [] })} />);
    await screen.findByRole('heading', { level: 1, name: "We can't find that page" });
  });

  it('keeps the built page when the read fails', async () => {
    const store = await makeStore();
    store.getRecipeBySlug = async () => Promise.reject(new Error('offline'));
    render(<LiveRecipe recipe={built} store={store} />);
    await settle();

    expect(heading()).toBe('Miso salmon');
  });
});

describe('LiveNotFound, on an unbuilt address', () => {
  async function renderAt(path: string, store: InMemoryRecipeStore) {
    render(
      <LiveNotFound store={store} pathname={path}>
        <h1>Not found</h1>
      </LiveNotFound>,
    );
    await settle();
  }

  it('shows an Admin the Recipe at that address', async () => {
    await renderAt(withBase('/recipes/miso-salmon/'), await makeStore());
    expect(heading()).toBe('Miso trout');
    expect(screen.queryByText('Draft')).not.toBeNull();
    expect(document.title).toBe('Miso trout · De Re Coquinaria');
  });

  it.each([
    ['a Visitor', withBase('/recipes/miso-salmon/'), false],
    ['an unknown Slug', withBase('/recipes/nothing/'), true],
    ['an address that is not a Recipe', withBase('/tags/miso-salmon/'), true],
  ])('stays not-found for %s', async (_case, path, admin) => {
    await renderAt(path, await makeStore({ admin }));
    expect(heading()).toBe('Not found');
  });
});
