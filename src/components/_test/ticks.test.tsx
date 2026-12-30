// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import LiveRecipe from '../LiveRecipe';
import RecipeView from '../RecipeView';
import { InMemoryRecipeStore } from '../../lib/in-memory-recipe-store';
import { makeRecipe } from '../../lib/testing/recipe-fixture';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const recipe = makeRecipe({
  slug: 'miso-salmon',
  ingredients: ['For the glaze:', '2 tbsp miso', '1 tbsp mirin'],
  steps: ['To cook:', 'Whisk.', 'Grill.'],
});

const names = () => screen.queryAllByRole('checkbox').map((box) => box.getAttribute('aria-label'));

const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
const tick = (name: string) => fireEvent.click(box(name));
const ticked = () => screen.queryAllByRole<HTMLInputElement>('checkbox').filter((each) => each.checked).map((each) => each.getAttribute('aria-label'));
const struckThrough = () => [...document.querySelectorAll('li.ticked')].map((li) => li.textContent);

const hours = (count: number) => count * 60 * 60 * 1000;
const startClock = () => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-05-01T12:00:00Z') });
const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);
const comeBack = () => fireEvent(document, new Event('visibilitychange'));

describe('Ticks on a Recipe', () => {
  it('offers a checkbox named after each ingredient and step, and none for a Sub-heading', () => {
    render(<RecipeView recipe={recipe} />);
    expect(names()).toEqual(['2 tbsp miso', '1 tbsp mirin', 'Whisk.', 'Grill.']);
  });

  it('marks a ticked line until it is unticked', () => {
    render(<RecipeView recipe={recipe} />);

    tick('2 tbsp miso');
    tick('Grill.');
    expect(ticked()).toEqual(['2 tbsp miso', 'Grill.']);
    expect(struckThrough()).toEqual(['2 tbsp miso', 'Grill.']);

    tick('2 tbsp miso');
    expect(struckThrough()).toEqual(['Grill.']);
  });

  it('does not tick a line when its text is tapped', () => {
    render(<RecipeView recipe={recipe} />);
    fireEvent.click(screen.getByText('Whisk.'));
    expect(ticked()).toEqual([]);
  });

  it('keeps ticks through a reload, separately for each Recipe', () => {
    render(<RecipeView recipe={recipe} />);
    tick('Whisk.');
    cleanup();

    render(<RecipeView recipe={{ ...recipe, slug: 'miso-trout' }} />);
    expect(ticked()).toEqual([]);
    cleanup();

    render(<RecipeView recipe={recipe} />);
    expect(ticked()).toEqual(['Whisk.']);
  });

  it('clears ticks on load 12 hours after the last change', () => {
    startClock();
    render(<RecipeView recipe={recipe} />);
    tick('Whisk.');
    wait(hours(11));
    tick('Grill.');
    cleanup();

    wait(hours(12) - 1);
    render(<RecipeView recipe={recipe} />);
    expect(ticked()).toEqual(['Whisk.', 'Grill.']);
    cleanup();

    wait(1);
    render(<RecipeView recipe={recipe} />);
    expect(ticked()).toEqual([]);
  });

  it('clears expired ticks when the page becomes visible again', () => {
    startClock();
    render(<RecipeView recipe={recipe} />);
    tick('Whisk.');

    wait(hours(11));
    comeBack();
    expect(ticked()).toEqual(['Whisk.']);

    wait(hours(1));
    comeBack();
    expect(ticked()).toEqual([]);
  });

  it('clears the Recipe\u2019s ticks at once with "Clear ticks"', () => {
    render(<RecipeView recipe={recipe} />);
    tick('Whisk.');

    fireEvent.click(screen.getByRole('button', { name: 'Clear ticks' }));
    expect(ticked()).toEqual([]);

    cleanup();
    render(<RecipeView recipe={recipe} />);
    expect(ticked()).toEqual([]);
  });

  it('keeps a tick on a moved line and drops it from an edited one', () => {
    const { rerender } = render(<RecipeView recipe={recipe} />);
    tick('2 tbsp miso');
    tick('Whisk.');

    rerender(<RecipeView recipe={{ ...recipe, ingredients: ['1 tbsp mirin', '2 tbsp miso'], steps: ['Whisk well.', 'Grill.'] }} />);
    expect(ticked()).toEqual(['2 tbsp miso']);
  });

  it('ticks identical lines separately', () => {
    const twice = { ...recipe, ingredients: ['1 egg', '1 egg'], steps: ['1 egg'] };
    render(<RecipeView recipe={twice} />);
    fireEvent.click(screen.getAllByRole('checkbox', { name: '1 egg' })[1]);
    cleanup();

    render(<RecipeView recipe={twice} />);
    expect(screen.getAllByRole<HTMLInputElement>('checkbox').map((each) => each.checked)).toEqual([false, true, false]);
  });

  it.each(['getItem', 'setItem', 'removeItem'] as const)('still ticks and clears when local storage %s fails', (method) => {
    startClock();
    const denied = () => {
      throw new DOMException('Denied', 'SecurityError');
    };
    // A stand-in, not a spy: happy-dom's storage does not give a spied method back.
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {}, [method]: denied });
    render(<RecipeView recipe={recipe} />);

    tick('Whisk.');
    comeBack();
    expect(ticked()).toEqual(['Whisk.']);

    fireEvent.click(screen.getByRole('button', { name: 'Clear ticks' }));
    expect(ticked()).toEqual([]);

    tick('Grill.');
    wait(hours(12));
    comeBack();
    expect(ticked()).toEqual([]);
  });

  it('hydrates the unticked built page without errors, then applies stored ticks', async () => {
    render(<RecipeView recipe={recipe} />);
    tick('Whisk.');
    cleanup();

    const container = document.body.appendChild(document.createElement('div'));
    container.innerHTML = renderToString(<RecipeView recipe={recipe} />);
    const onRecoverableError = vi.fn();
    const consoleError = vi.spyOn(console, 'error');
    const root = await act(async () => hydrateRoot(container, <RecipeView recipe={recipe} />, { onRecoverableError }));

    expect(ticked()).toEqual(['Whisk.']);
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
  });

  it('keeps an Admin\u2019s ticks in Live View, on a Draft, without writing to the store', async () => {
    const account = { email: 'admin@example.test', password: 'correct horse' };
    const store = new InMemoryRecipeStore([account]);
    store.recipes.push({ ...recipe, title: 'Miso trout', status: 'draft' });
    await store.logIn(account.email, account.password);
    const before = structuredClone(store.recipes);
    render(<LiveRecipe recipe={recipe} store={store} />);
    await screen.findByRole('heading', { level: 1, name: 'Miso trout' });

    tick('Whisk.');

    expect(ticked()).toEqual(['Whisk.']);
    expect(store.recipes).toEqual(before);
  });
});
