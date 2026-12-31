// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import EditRecipeForm from '../EditRecipeForm';
import LiveRecipe from '../LiveRecipe';
import LiveNotFound from '../LiveNotFound';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import { makeRecipe } from '../../lib/testing/recipe-fixture';
import { withBase } from '../../lib/base-path';

afterEach(cleanup);

const account = { email: 'admin@example.test', password: 'correct horse' };
const categories = ['Lunch', 'Dinner'].map((name) => ({ slug: name.toLowerCase(), name }));
const recipe = makeRecipe({
  slug: 'miso-salmon',
  title: 'Miso salmon',
  ingredients: ['For the glaze:', '2 tbsp miso'],
  steps: ['Whisk.', 'Grill.'],
  categories: ['dinner'],
  tags: ['make-ahead', 'quick'],
  prepMinutes: 0,
  cookMinutes: 12,
  servings: 2,
  notes: 'Good cold.',
});

async function makeStore({ admin = true, status = 'published' as 'published' | 'draft' } = {}) {
  const store = new InMemoryRecipeStore([account]);
  store.recipes.push({ ...recipe, status });
  if (admin) await store.logIn(account.email, account.password);
  return store;
}

async function renderEdit(store: InMemoryRecipeStore, navigate = vi.fn()) {
  render(<EditRecipeForm store={store} categories={categories} navigate={navigate} search="?slug=miso-salmon" />);
  await screen.findByLabelText(/^Title/);
  return navigate;
}

const value = (label: RegExp) => (screen.getByLabelText(label) as HTMLInputElement).value;
const type = (label: RegExp, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)));

describe('the Edit button', () => {
  const href = () => screen.getByRole('link', { name: 'Edit' }).getAttribute('href');

  it('appears for an Admin on a built Recipe page and goes on log out', async () => {
    const store = await makeStore();
    render(<LiveRecipe recipe={recipe} store={store} />);
    await screen.findByRole('link', { name: 'Edit' });
    expect(href()).toBe(withBase('/edit/?slug=miso-salmon'));

    await act(() => store.logOut());
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
  });

  it('appears on a Recipe the build has not produced', async () => {
    render(
      <LiveNotFound store={await makeStore()} pathname={withBase('/recipes/miso-salmon/')}>
        <h1>Not found</h1>
      </LiveNotFound>,
    );
    await screen.findByRole('link', { name: 'Edit' });
  });

  it('is not shown to a Visitor', async () => {
    render(<LiveRecipe recipe={recipe} store={await makeStore({ admin: false })} />);
    await settle();
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
  });
});

describe('EditRecipeForm', () => {
  it('is prefilled with every field', async () => {
    await renderEdit(await makeStore());

    expect(value(/^Title/)).toBe('Miso salmon');
    expect(value(/^Ingredients/)).toBe('For the glaze:\n2 tbsp miso');
    expect(value(/^Steps/)).toBe('Whisk.\nGrill.');
    expect(value(/^Tags/)).toBe('Make Ahead, Quick');
    expect(value(/^Prep/)).toBe('0');
    expect(value(/^Cook/)).toBe('12');
    expect(value(/^Servings/)).toBe('2');
    expect(value(/^Notes/)).toBe('Good cold.');
    expect(screen.getByRole('button', { name: 'Dinner' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Lunch' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('explains the Sub-heading rule beside Steps', async () => {
    await renderEdit(await makeStore());

    const field = screen.getByLabelText(/^Steps/).parentElement!;
    expect(field.textContent).toContain('End a line with “:” to make it a sub-heading.');
  });

  it('keeps step Sub-headings unchanged through an edit', async () => {
    const store = await makeStore();
    const steps = ['For the glaze:', 'Whisk.', 'To finish:', 'Grill.'];
    store.recipes[0].steps = steps;
    const navigate = await renderEdit(store);

    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].steps).toEqual(steps);
  });

  it('saves a rename at the same address and returns to it', async () => {
    const store = await makeStore();
    const navigate = await renderEdit(store);

    type(/^Title/, 'Miso trout');
    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalledWith(withBase('/recipes/miso-salmon/')));
    expect(store.recipes).toMatchObject([{ slug: 'miso-salmon', title: 'Miso trout', status: 'published', prepMinutes: 0 }]);
  });

  it('saves a °C inserted into the prefilled Notes', async () => {
    const store = await makeStore();
    const navigate = await renderEdit(store);

    (screen.getByLabelText(/^Notes/) as HTMLTextAreaElement).setSelectionRange(4, 4);
    click('Insert °C in Notes');
    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].notes).toBe('Good°C cold.');
  });

  it.each([
    ['published', 'Back to Draft', 'draft'],
    ['draft', 'Publish', 'published'],
    ['draft', 'Save draft', 'draft'],
  ] as const)('on a %s Recipe, "%s" leaves it %s', async (from, button, to) => {
    const store = await makeStore({ status: from });
    const navigate = await renderEdit(store);

    click(button);

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].status).toBe(to);
  });

  it('does not publish a Draft when the form is submitted with Enter', async () => {
    const store = await makeStore({ status: 'draft' });
    const navigate = await renderEdit(store);

    fireEvent.submit(screen.getByLabelText(/^Title/).closest('form')!);

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0].status).toBe('draft');
  });

  it('keeps Recipe Links as they were written', async () => {
    const store = await makeStore();
    const lines = {
      ingredients: ['2 tbsp [green sauce](salsa-verde)'],
      steps: ['Serve with [rice](gone).'],
      notes: 'See [tacos](tacos).',
    };
    store.recipes[0] = { ...store.recipes[0], ...lines };
    const navigate = await renderEdit(store);

    click('Save');

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(store.recipes[0]).toMatchObject(lines);
  });

  it('keeps the typed text when the save fails', async () => {
    const store = await makeStore();
    store.update = async () => Promise.reject(new Error('offline'));
    const navigate = await renderEdit(store);

    type(/^Notes/, 'Better warm.');
    click('Save');

    expect((await screen.findByRole('alert')).textContent).toContain('Could not save.');
    expect(value(/^Notes/)).toBe('Better warm.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('offers a Visitor no form', async () => {
    render(<EditRecipeForm store={await makeStore({ admin: false })} categories={categories} search="?slug=miso-salmon" />);
    await screen.findByRole('link', { name: 'Log in' });
    expect(screen.queryByLabelText(/^Title/)).toBeNull();
  });

  it.each(['?slug=no-such', ''])('is not-found for the address "%s"', async (search) => {
    render(<EditRecipeForm store={await makeStore()} categories={categories} search={search} />);
    await screen.findByRole('heading', { name: "We can't find that page" });
  });

  it('says so when the Recipe cannot be read', async () => {
    const store = await makeStore();
    store.getRecipeBySlug = async () => Promise.reject(new Error('offline'));
    render(<EditRecipeForm store={store} categories={categories} search="?slug=miso-salmon" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Could not load');
  });
});
