import { parseRecipeLines } from './recipe-lines';
import type { Recipe, TagWithName } from './recipe-source';
import type { NewRecipe } from './recipe-store';
import { tagSlug } from './tags';

// The Recipe form exactly as typed.
export interface RecipeFormFields {
  title: string;
  ingredients: string;
  steps: string;
  categories: string[];
  tags: string;
  prepMinutes: string;
  cookMinutes: string;
  servings: string;
  notes: string;
}

export const emptyRecipeForm: RecipeFormFields = {
  title: '',
  ingredients: '',
  steps: '',
  categories: [],
  tags: '',
  prepMinutes: '',
  cookMinutes: '',
  servings: '',
  notes: '',
};

// A stored Recipe as the text that parses back into it.
export function toRecipeForm(recipe: Recipe): RecipeFormFields {
  const number = (value: number | null) => (value === null ? '' : String(value));
  return {
    title: recipe.title,
    ingredients: recipe.ingredients.join('\n'),
    steps: recipe.steps.join('\n'),
    categories: recipe.categories.map((category) => category.slug),
    tags: recipe.tags.map((tag) => tag.name).join(', '),
    prepMinutes: number(recipe.prepMinutes),
    cookMinutes: number(recipe.cookMinutes),
    servings: number(recipe.servings),
    notes: recipe.notes ?? '',
  };
}

export type ParsedRecipeForm = { ok: true; recipe: NewRecipe } | { ok: false; problems: string[] };

// The database stores these as smallint.
const MAX_NUMBER = 32767;

const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

function parseTags(text: string): TagWithName[] {
  const tags = new Map<string, string>();
  for (const name of text.split(',').map((part) => part.trim())) {
    const slug = tagSlug(name);
    if (slug && !tags.has(slug)) tags.set(slug, name);
  }
  return [...tags].map(([slug, name]) => ({ slug, name }));
}

export function parseRecipeForm(fields: RecipeFormFields, status: NewRecipe['status']): ParsedRecipeForm {
  const title = fields.title.trim();
  const ingredients = lines(fields.ingredients);
  const steps = lines(fields.steps);
  const problems: string[] = [];
  const onlySubHeadings = (list: string[]) => parseRecipeLines(list).every((line) => line.heading);

  if (!title) problems.push('Add a title.');
  if (onlySubHeadings(ingredients)) problems.push('Add at least one ingredient.');
  if (onlySubHeadings(steps)) problems.push('Add at least one step.');
  if (fields.categories.length === 0) problems.push('Pick at least one Category.');

  function optionalNumber(text: string, min: number, problem: string): number | null {
    const trimmed = text.trim();
    if (!trimmed) return null;
    const value = Number(trimmed);
    if (!/^\d+$/.test(trimmed) || value < min || value > MAX_NUMBER) problems.push(problem);
    return value;
  }

  const prepMinutes = optionalNumber(fields.prepMinutes, 0, 'Prep time must be a whole number of minutes.');
  const cookMinutes = optionalNumber(fields.cookMinutes, 0, 'Cook time must be a whole number of minutes.');
  const servings = optionalNumber(fields.servings, 1, 'Servings must be a whole number, 1 or more.');

  if (problems.length > 0) return { ok: false, problems };

  return {
    ok: true,
    recipe: {
      title,
      ingredients,
      steps,
      categories: fields.categories,
      tags: parseTags(fields.tags),
      prepMinutes,
      cookMinutes,
      servings,
      notes: fields.notes.trim() || null,
      status,
    },
  };
}
