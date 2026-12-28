import { describe, expect, it } from 'vitest';
import { recipeSlug } from './recipe-slug';

describe('recipeSlug', () => {
  it('derives an address from the title', () => {
    expect(recipeSlug("  Nan's Crème Brûlée (the best!) ")).toBe('nans-creme-brulee-the-best');
  });

  it('stays short enough to be a file name in the build', () => {
    expect(recipeSlug(`${'a'.repeat(79)} ${'b'.repeat(300)}`)).toBe('a'.repeat(79));
  });

  it('still gives an address when the title has no letters or digits', () => {
    expect(recipeSlug('🍰')).toBe('recipe');
  });
});
