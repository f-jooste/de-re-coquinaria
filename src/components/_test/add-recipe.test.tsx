// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddRecipeButton from '../AddRecipeButton';
import AddRecipeForm from '../AddRecipeForm';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';

afterEach(cleanup);

const NAMES = ['Drinks', 'Breakfast', 'Lunch', 'Dinner', 'Desserts', 'Snacks & sides'];
const categories = NAMES.map((name) => ({ slug: name.split(' ')[0].toLowerCase(), name }));

const account = { email: 'admin@example.test', password: 'correct horse' };
const makeStore = () => new InMemoryRecipeStore([account]);

async function adminStore() {
  const store = makeStore();
  await store.logIn(account.email, account.password);
  return store;
}

const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const toggle = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed');
const publish = () => toggle('Publish');

function fillRequired() {
  type(/^Title/, 'Lemon Posset');
  type(/^Ingredients/, '600 ml cream\n\n150 g sugar');
  type(/^Steps/, 'Boil.\nChill.');
  toggle('Desserts');
}

async function renderForm(store: InMemoryRecipeStore, navigate = vi.fn()) {
  render(<AddRecipeForm store={store} categories={categories} navigate={navigate} />);
  await screen.findByRole('button', { name: 'Publish' });
}

describe('AddRecipeButton', () => {
  it('appears for an Admin, linking to the Add form, and goes on log out', async () => {
    const store = await adminStore();
    render(<AddRecipeButton store={store} />);

    const link = await screen.findByRole('link', { name: 'Add a Recipe' });
    expect(link.getAttribute('href')).toMatch(/\/add\/$/);

    await store.logOut();
    await waitFor(() => expect(screen.queryByRole('link')).toBeNull());
  });

  it('is not shown to a Visitor', async () => {
    const store = makeStore();
    render(<AddRecipeButton store={store} />);
    await store.isLoggedIn();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('AddRecipeForm', () => {
  it('offers a Visitor no form', async () => {
    render(<AddRecipeForm store={makeStore()} categories={categories} />);
    await screen.findByRole('link', { name: 'Log in' });
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
  });

  it('highlights toggled Categories', async () => {
    await renderForm(await adminStore());
    for (const name of NAMES) expect(pressed(name)).toBe('false');

    toggle('Lunch');
    expect(pressed('Lunch')).toBe('true');
    expect(screen.getByRole('button', { name: 'Lunch' }).className).toContain('chip-on');

    toggle('Lunch');
    expect(pressed('Lunch')).toBe('false');
  });

  it('publishes the Recipe and opens its page', async () => {
    const store = await adminStore();
    const navigate = vi.fn();
    await renderForm(store, navigate);

    fillRequired();
    type(/^Tags/, 'Make Ahead, citrus');
    type(/^Servings/, '4');
    publish();

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringMatching(/\/recipes\/lemon-posset\/$/)));
    expect(store.recipes).toMatchObject([
      {
        slug: 'lemon-posset',
        status: 'published',
        ingredients: ['600 ml cream', '150 g sugar'],
        steps: ['Boil.', 'Chill.'],
        categories: [{ slug: 'desserts', name: 'Desserts' }],
        tags: [{ slug: 'make-ahead', name: 'Make Ahead' }, { slug: 'citrus', name: 'citrus' }],
        servings: 4,
        prepMinutes: null,
      },
    ]);
  });

  it('names the missing fields and saves nothing', async () => {
    const store = await adminStore();
    await renderForm(store);

    type(/^Title/, 'Half done');
    publish();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Add at least one ingredient.');
    expect(alert.textContent).toContain('Add at least one step.');
    expect(alert.textContent).toContain('Pick at least one Category.');
    expect(alert.textContent).not.toContain('title');
    expect(store.recipes).toEqual([]);
  });

  it.each([
    ['is refused', async () => ({ ok: false }) as const],
    ['throws', async () => Promise.reject(new Error('offline'))],
  ])('keeps the typed text when the save %s, and can retry', async (_case, failing) => {
    const store = await adminStore();
    const save = store.save.bind(store);
    store.save = failing;
    const navigate = vi.fn();
    await renderForm(store, navigate);

    fillRequired();
    publish();

    expect((await screen.findByRole('alert')).textContent).toContain('Could not save.');
    expect(navigate).not.toHaveBeenCalled();
    expect((screen.getByLabelText(/^Steps/) as HTMLTextAreaElement).value).toBe('Boil.\nChill.');
    expect(pressed('Desserts')).toBe('true');

    store.save = save;
    publish();
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes).toHaveLength(1);
  });

  it('saves a Draft and opens its page', async () => {
    const store = await adminStore();
    const navigate = vi.fn();
    await renderForm(store, navigate);

    fillRequired();
    toggle('Save draft');

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringMatching(/\/recipes\/lemon-posset\/$/)));
    expect(store.recipes).toMatchObject([{ slug: 'lemon-posset', status: 'draft' }]);
  });

  it('asks a Draft for the same required fields as Publish', async () => {
    const store = await adminStore();
    await renderForm(store);

    toggle('Save draft');

    const alert = await screen.findByRole('alert');
    for (const problem of ['title', 'ingredient', 'step', 'Category']) expect(alert.textContent).toContain(problem);
    expect(store.recipes).toEqual([]);
  });
});

describe('the °C button', () => {
  const field = (label: RegExp) => screen.getByLabelText(label) as HTMLTextAreaElement;

  it.each(['Steps', 'Notes'])('replaces the selection in %s and leaves the cursor after it', async (name) => {
    await renderForm(await adminStore());
    const textarea = field(new RegExp(`^${name}`));
    type(new RegExp(`^${name}`), 'Bake at 180 degrees.');
    textarea.setSelectionRange(11, 19);

    toggle(`Insert °C in ${name}`);

    expect(textarea.value).toBe('Bake at 180°C.');
    expect(document.activeElement).toBe(textarea);
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([13, 13]);
  });

  it('is not offered on Ingredients', async () => {
    await renderForm(await adminStore());
    expect(screen.getAllByRole('button', { name: /°C/ }).map((b) => b.getAttribute('aria-label')))
      .toEqual(['Insert °C in Steps', 'Insert °C in Notes']);
  });

  it('saves what it inserted, without submitting the form itself', async () => {
    const store = await adminStore();
    const navigate = vi.fn();
    await renderForm(store, navigate);
    fillRequired();

    toggle('Insert °C in Steps');

    expect(screen.queryByRole('alert')).toBeNull();
    expect(store.recipes).toHaveLength(0);

    publish();
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].steps).toEqual(['Boil.', 'Chill.°C']);
  });

  it('leaves typed text as it is', async () => {
    await renderForm(await adminStore());
    type(/^Steps/, 'Bake at 180 degrees, 180 C, 180oC.');
    expect(field(/^Steps/).value).toBe('Bake at 180 degrees, 180 C, 180oC.');
  });
});
