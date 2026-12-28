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
});
