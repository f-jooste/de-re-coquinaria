// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AddRecipeForm from '../AddRecipeForm';
import EditRecipeForm from '../EditRecipeForm';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import { makeRecipe } from '../../lib/testing/recipe-fixture';
import { parseRecipeLinks } from '../../lib/recipe-links';

afterEach(cleanup);

const account = { email: 'admin@example.test', password: 'correct horse' };
const categories = [{ slug: 'dinner', name: 'Dinner' }];

async function adminStore() {
  const store = new InMemoryRecipeStore([account]);
  store.recipes.push(
    makeRecipe({ slug: 'miso-glaze', title: 'Miso glaze' }),
    makeRecipe({ slug: 'flatbread', title: 'Flatbread', status: 'draft' }),
    makeRecipe({ slug: 'old-stock', title: 'Old stock', archivedAt: '2026-01-01T00:00:00Z' }),
  );
  await store.logIn(account.email, account.password);
  return store;
}

async function renderAdd(store: InMemoryRecipeStore) {
  render(<AddRecipeForm store={store} categories={categories} navigate={vi.fn()} />);
  await screen.findByLabelText(/^Title/);
}

const field = (name: string) => screen.getByLabelText(new RegExp(`^${name}`)) as HTMLTextAreaElement;
const type = (name: string, text: string) => fireEvent.change(field(name), { target: { value: text } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const picker = () => screen.getByRole('group', { name: /^Link a Recipe/ });
const offered = () => within(picker()).queryAllByRole('listitem').map((item) => item.textContent);
const search = (text: string) => fireEvent.change(screen.getByLabelText('Search Recipes by title'), { target: { value: text } });

async function open(name: string) {
  click(`Link Recipe in ${name}`);
  await waitFor(() => expect(within(picker()).queryByText('Loading Recipes…')).toBeNull());
}

describe('the Link Recipe button', () => {
  it.each(['Ingredients', 'Steps', 'Notes'])('inserts the picked Recipe at the cursor in %s and returns focus', async (name) => {
    await renderAdd(await adminStore());
    type(name, 'Brush with  now.');
    field(name).setSelectionRange(11, 11);

    await open(name);
    click('Miso glaze');

    expect(field(name).value).toBe('Brush with [Miso glaze](miso-glaze) now.');
    expect(document.activeElement).toBe(field(name));
    expect(field(name).selectionStart).toBe(35);
    expect(screen.queryByRole('group', { name: /^Link a Recipe/ })).toBeNull();
  });

  it('offers Published and Draft Recipes, Drafts labelled, but not Archived ones', async () => {
    await renderAdd(await adminStore());
    await open('Steps');

    expect(offered().sort()).toEqual(['FlatbreadDraft', 'Miso glaze']);
  });

  it('leaves out the Recipe being edited', async () => {
    render(<EditRecipeForm store={await adminStore()} categories={categories} search="?slug=miso-glaze" />);
    await screen.findByLabelText(/^Title/);
    await open('Notes');

    expect(offered()).toEqual(['FlatbreadDraft']);
  });

  it('is searchable by title, whatever the case', async () => {
    await renderAdd(await adminStore());
    await open('Steps');

    search(' GLAZE');
    expect(offered()).toEqual(['Miso glaze']);

    search('soup');
    expect(offered()).toEqual([]);
    expect(within(picker()).getByText('No Recipes match.')).toBeTruthy();
  });

  it('does not submit the form on Enter in the search box', async () => {
    await renderAdd(await adminStore());
    await open('Steps');

    // false: the browser's implicit submission was prevented.
    expect(fireEvent.keyDown(screen.getByLabelText('Search Recipes by title'), { key: 'Enter' })).toBe(false);
  });

  it.each([
    ['its Close button', () => click('Close')],
    ['Escape', () => fireEvent.keyDown(screen.getByLabelText('Search Recipes by title'), { key: 'Escape' })],
    ['the button again', () => click('Link Recipe in Steps')],
  ])('closes by %s, leaving the text untouched', async (_, close) => {
    await renderAdd(await adminStore());
    type('Steps', 'Grill.');
    await open('Steps');

    close();

    expect(screen.queryByRole('group', { name: /^Link a Recipe/ })).toBeNull();
    expect(field('Steps').value).toBe('Grill.');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Link Recipe in Steps' }));
  });

  it('says so when Recipes cannot be loaded, keeping the typed text', async () => {
    const store = await adminStore();
    store.getAllRecipes = () => Promise.reject(new Error('offline'));
    await renderAdd(store);
    type('Steps', 'Grill.');

    await open('Steps');

    expect(within(picker()).getByRole('alert').textContent).toMatch(/Could not load Recipes/);
    expect(field('Steps').value).toBe('Grill.');
  });
});

describe('a picked Recipe Link', () => {
  it('still works once saved with the words edited, even from a bracketed title', async () => {
    const store = await adminStore();
    store.recipes.push(makeRecipe({ slug: 'bread-no-knead', title: 'Bread [no knead]' }));
    await renderAdd(store);
    type('Title', 'Toast');
    type('Ingredients', '1 loaf of ');
    field('Ingredients').setSelectionRange(10, 10);
    await open('Ingredients');
    click('Bread [no knead]');
    type('Ingredients', field('Ingredients').value.replace('Bread (no knead)', 'yesterday’s bread'));
    type('Steps', 'Toast.');
    click('Dinner');

    click('Publish');

    await waitFor(() => expect(store.recipes.some((r) => r.slug === 'toast')).toBe(true));
    const saved = store.recipes.find((r) => r.slug === 'toast')!;
    expect(parseRecipeLinks(saved.ingredients[0])[1]).toEqual({ text: 'yesterday’s bread', slug: 'bread-no-knead' });
  });
});
