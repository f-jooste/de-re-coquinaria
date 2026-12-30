import { describe, expect, it } from 'vitest';
import { emptyRecipeForm, parseRecipeForm, type RecipeFormFields } from './recipe-form';

const filled: RecipeFormFields = {
  ...emptyRecipeForm,
  title: '  Lemon Posset  ',
  ingredients: 'For the cream:\n\n  600 ml cream  \n150 g sugar\n',
  steps: 'Boil.\n \nChill.',
  categories: ['desserts'],
};

const parsed = (over: Partial<RecipeFormFields> = {}) => {
  const result = parseRecipeForm({ ...filled, ...over }, 'published');
  if (!result.ok) throw new Error(result.problems.join(', '));
  return result.recipe;
};

describe('parseRecipeForm', () => {
  it('trims, ignores blank lines and leaves optional fields empty', () => {
    expect(parsed()).toEqual({
      title: 'Lemon Posset',
      ingredients: ['For the cream:', '600 ml cream', '150 g sugar'],
      steps: ['Boil.', 'Chill.'],
      categories: ['desserts'],
      tags: [],
      prepMinutes: null,
      cookMinutes: null,
      servings: null,
      notes: null,
      status: 'published',
    });
  });

  it('reads the optional fields', () => {
    expect(parsed({ prepMinutes: '10', cookMinutes: '0', servings: '4', notes: ' Keeps. ' })).toMatchObject({
      prepMinutes: 10,
      cookMinutes: 0,
      servings: 4,
      notes: 'Keeps.',
    });
  });

  it('names every missing required field', () => {
    expect(parseRecipeForm({ ...emptyRecipeForm, title: ' ', ingredients: '\n \n' }, 'published')).toEqual({
      ok: false,
      problems: ['Add a title.', 'Add at least one ingredient.', 'Add at least one step.', 'Pick at least one Category.'],
    });
  });

  it('does not count a sub-heading as an ingredient', () => {
    expect(parseRecipeForm({ ...filled, ingredients: 'For the sauce:' }, 'published')).toEqual({
      ok: false,
      problems: ['Add at least one ingredient.'],
    });
  });

  it('does not count a sub-heading as a step', () => {
    expect(parseRecipeForm({ ...filled, steps: 'For the sauce:  \nTo finish:' }, 'published')).toEqual({
      ok: false,
      problems: ['Add at least one step.'],
    });
  });

  it('names numbers that are not whole or are out of range', () => {
    expect(parseRecipeForm({ ...filled, prepMinutes: '1.5', cookMinutes: '40000', servings: '0' }, 'published')).toEqual({
      ok: false,
      problems: [
        'Prep time must be a whole number of minutes.',
        'Cook time must be a whole number of minutes.',
        'Servings must be a whole number, 1 or more.',
      ],
    });
  });

  it('drops blank and duplicate Tags, slugging lowercase with spaces hyphenated', () => {
    expect(parsed({ tags: 'Make Ahead, , make   ahead,Citrus,CITRUS,' }).tags).toEqual([
      { slug: 'make-ahead', name: 'Make Ahead' },
      { slug: 'citrus', name: 'Citrus' },
    ]);
  });

  it('keeps characters that would break a Tag page address out of its slug', () => {
    expect(parsed({ tags: 'Mac/Cheese, /, ..' }).tags).toEqual([{ slug: 'mac-cheese', name: 'Mac/Cheese' }]);
  });
});
