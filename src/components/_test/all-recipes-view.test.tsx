// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import AllRecipesView from '../AllRecipesView';
import { makeRecipe } from '../../lib/testing/recipe-fixture';

afterEach(cleanup);

describe('AllRecipesView in the browser', () => {
  it('lists the Recipes it is given, and follows a changed list', () => {
    const { rerender } = render(<AllRecipesView recipes={[]} />);
    expect(screen.queryByText(/No Recipes here yet/)).not.toBeNull();

    rerender(<AllRecipesView recipes={[makeRecipe({ slug: 'miso-salmon', title: 'Miso salmon' })]} />);
    expect(screen.getByRole('link', { name: /Miso salmon/ }).getAttribute('href')).toMatch(/\/recipes\/miso-salmon\/$/);
  });
});
