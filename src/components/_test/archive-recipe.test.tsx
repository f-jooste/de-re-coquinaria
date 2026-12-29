// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import LiveRecipe from '../LiveRecipe';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import { makeRecipe } from '../../lib/testing/recipe-fixture';
import { withBase } from '../../lib/base-path';

afterEach(cleanup);

const account = { email: 'admin@example.test', password: 'correct horse' };
const recipe = makeRecipe({ slug: 'miso-salmon', title: 'Miso salmon' });
const archived = makeRecipe({ slug: 'miso-salmon', title: 'Miso salmon', archivedAt: '2026-02-01T00:00:00.000Z' });

async function makeStore({ admin = true, recipes = [recipe] } = {}) {
  const store = new InMemoryRecipeStore([account]);
  store.recipes.push(...recipes);
  if (admin) await store.logIn(account.email, account.password);
  return store;
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)));
const button = (name: string) => screen.queryByRole('button', { name });
const click = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await settle();
};

describe('Archiving from the Recipe page', () => {
  it('archives the Recipe and opens the Archived list', async () => {
    const store = await makeStore();
    const navigate = vi.fn();
    render(<LiveRecipe recipe={recipe} store={store} navigate={navigate} />);
    await settle();
    await click('Archive');

    expect(store.recipes[0].archivedAt).not.toBeNull();
    expect(navigate).toHaveBeenCalledWith(withBase('/archived/'));
  });

  it('shows a Visitor no Archive control', async () => {
    render(<LiveRecipe recipe={recipe} store={await makeStore({ admin: false })} />);
    await settle();

    expect(button('Archive')).toBeNull();
  });

  it('labels an Archived Recipe for an Admin, offering neither Archive nor Delete forever', async () => {
    render(<LiveRecipe recipe={recipe} store={await makeStore({ recipes: [archived] })} />);
    await settle();

    expect(screen.queryByText('Archived')).not.toBeNull();
    expect(button('Archive')).toBeNull();
    expect(button('Delete forever')).toBeNull();
  });

  it('says so and stays on the page when archiving fails', async () => {
    const store = await makeStore();
    store.archive = async () => false;
    const navigate = vi.fn();
    render(<LiveRecipe recipe={recipe} store={store} navigate={navigate} />);
    await settle();
    await click('Archive');

    expect(screen.getByRole('alert').textContent).toContain('Could not archive');
    expect(navigate).not.toHaveBeenCalled();
  });
});
