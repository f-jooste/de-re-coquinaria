// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import LiveNotFound from '../LiveNotFound';
import LiveRecipe from '../LiveRecipe';
import RecipeView from '../RecipeView';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import { makeRecipe } from '../../lib/testing/recipe-fixture';
import { withBase } from '../../lib/base-path';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const links = () =>
  [...document.querySelectorAll<HTMLAnchorElement>('.ing a, .steps a, .recipe-notes a')].map((a) => [a.textContent, a.getAttribute('href')]);
const link = (words: string, slug: string) => [words, withBase(`/recipes/${slug}/`)];
const lines = () => [...document.querySelectorAll('.ing li, .steps li, .recipe-notes p')].map((each) => each.textContent);

const recipe = makeRecipe({
  slug: 'tacos',
  ingredients: ['For the [salsa](salsa):', '[tortillas](tortillas) with [crema](crema)'],
  steps: ['With the [salsa](salsa):', 'Warm the [tortillas](tortillas).'],
  notes: 'Good with [crema](crema).',
});

describe('Recipe Links', () => {
  it('shows each as its words, linking to the Recipe in the same tab', () => {
    render(<RecipeView recipe={recipe} openable={['salsa', 'tortillas', 'crema']} />);

    expect(links()).toEqual([
      link('salsa', 'salsa'),
      link('tortillas', 'tortillas'),
      link('crema', 'crema'),
      link('salsa', 'salsa'),
      link('tortillas', 'tortillas'),
      link('crema', 'crema'),
    ]);
    expect(lines()).toEqual([
      'For the salsa:',
      'tortillas with crema',
      'With the salsa:',
      'Warm the tortillas.',
      'Good with crema.',
    ]);
    expect(document.querySelector('a[target]')).toBeNull();
  });

  it('names checkboxes with the words, and does not tick when a link is tapped', () => {
    render(<RecipeView recipe={recipe} openable={['tortillas']} />);
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'tortillas with crema',
      'Warm the tortillas.',
    ]);

    fireEvent.click(screen.getAllByRole('link', { name: 'tortillas' })[0]);
    expect(screen.queryAllByRole<HTMLInputElement>('checkbox').some((box) => box.checked)).toBe(false);
  });
});

describe('Recipe Links in Live View', () => {
  const account = { email: 'admin@example.test', password: 'correct horse' };
  const linking = makeRecipe({
    slug: 'tacos',
    title: 'Tacos',
    notes: '[a](published), [b](draft), [c](archived), [d](gone)',
  });
  const targets = [
    makeRecipe({ slug: 'published' }),
    makeRecipe({ slug: 'draft', status: 'draft' }),
    makeRecipe({ slug: 'archived', archivedAt: '2026-01-01T00:00:00.000Z' }),
  ];
  const all = [link('a', 'published'), link('b', 'draft'), link('c', 'archived')];

  async function makeStore() {
    const store = new InMemoryRecipeStore([account]);
    store.recipes.push(linking, ...targets);
    await store.logIn(account.email, account.password);
    return store;
  }

  it('links an Admin to Drafts and Archived Recipes too, but not to a missing one, until log out', async () => {
    const store = await makeStore();
    render(<LiveRecipe recipe={linking} openable={['published', 'gone']} store={store} />);

    await waitFor(() => expect(links()).toEqual(all));
    expect(lines()).toContain('a, b, c, d');

    await act(() => store.logOut());
    expect(links()).toEqual([link('a', 'published'), link('d', 'gone')]);
  });

  it('keeps the built links when the Recipes cannot be read', async () => {
    const store = await makeStore();
    store.getArchivedRecipes = async () => Promise.reject(new Error('offline'));
    render(<LiveRecipe recipe={linking} openable={['published']} store={store} />);
    await act(() => new Promise<void>((resolve) => setTimeout(resolve)));

    expect(links()).toEqual([link('a', 'published')]);
  });

  it('still links to Drafts and Archived Recipes when the Recipe itself cannot be read, without a message', async () => {
    const store = await makeStore();
    store.getRecipeBySlug = async () => Promise.reject(new Error('offline'));
    render(<LiveRecipe recipe={linking} openable={['published']} store={store} />);

    await waitFor(() => expect(links()).toEqual(all));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('links an Admin the same way on a Recipe the build has not produced', async () => {
    render(
      <LiveNotFound store={await makeStore()} pathname={withBase('/recipes/tacos/')}>
        <h1>Not found</h1>
      </LiveNotFound>,
    );
    await waitFor(() => expect(links()).toEqual(all));
  });
});
