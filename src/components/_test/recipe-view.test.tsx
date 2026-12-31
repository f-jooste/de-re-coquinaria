// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import RecipeView from '../RecipeView';
import { makeRecipe } from '../../lib/testing/recipe-fixture';

afterEach(cleanup);

describe('RecipeView in the browser', () => {
  it('renders the Recipe it is given, and follows a changed one', () => {
    const { rerender } = render(<RecipeView recipe={makeRecipe({ title: 'Miso salmon' })} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Miso salmon');

    rerender(<RecipeView recipe={makeRecipe({ title: 'Miso trout' })} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Miso trout');
  });

  it('shows a colon-suffixed step as an unnumbered Sub-heading, restarting the numbers under each', () => {
    const steps = ['Heat the oven.', 'For the sauce:  ', 'Chop.', 'Simmer.', 'To finish:', 'Serve.'];
    render(<RecipeView recipe={makeRecipe({ ingredients: ['1 egg'], steps })} />);

    const list = screen.getByRole('heading', { name: 'Steps' }).parentElement!;
    const shown = [...list.querySelectorAll('li')].map((li) => [li.textContent?.trim(), li.getAttribute('value'), li.className]);
    expect(shown).toEqual([
      ['Heat the oven.', '1', ''],
      ['For the sauce:', null, 'steps-h'],
      ['Chop.', '1', ''],
      ['Simmer.', '2', ''],
      ['To finish:', null, 'steps-h'],
      ['Serve.', '1', ''],
    ]);
  });
});
