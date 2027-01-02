import { describe, expect, it } from 'vitest';
import { createContainer } from '../../../lib/testing/astro-container';
import RecipePage from '../[slug].astro';
import { makeRecipe } from '../../../lib/testing/recipe-fixture';
import { HIDE_FAILED_PHOTOS } from '../../../lib/hide-failed-photos';
import { placeholderTile } from '../../../lib/placeholder-tile';
import { InMemoryRecipeSource } from '../../../lib/in-memory-recipe-source';
import { buildRecipeRoutes } from '../../../lib/recipe-routes';
import type { Recipe } from '../../../lib/recipe-source';
import { withBase } from '../../../lib/base-path';

// Renders the page against a second, in-memory RecipeSource — the one test seam this
// milestone establishes — never against a JSON file.

async function renderRecipe(overrides: Parameters<typeof makeRecipe>[0] = {}, others: Recipe[] = []) {
  const fixture = makeRecipe(overrides);
  const routes = buildRecipeRoutes(new InMemoryRecipeSource([fixture, ...others]));
  const { props } = routes.find((route) => route.params.slug === fixture.slug)!;
  const { recipe } = props;
  const container = await createContainer();
  const page = await container.renderToString(RecipePage, { props });
  // Drop the island wrapper: the props it serialises must not satisfy assertions about what is shown.
  const html = page.replace(/<astro-island [^>]*>|<\/astro-island>|<!-- -->/g, '');
  return { html, recipe };
}

describe('Recipe page', () => {
  it('renders the title, breadcrumb, Ingredients, Steps, Categories and Tags', async () => {
    const { html } = await renderRecipe({
      slug: 'chicken-tinga-tacos',
      title: 'Chicken tinga tacos',
      ingredients: ['For the sauce:', '3 ripe tomatoes, quartered'],
      steps: ['Simmer the chicken.', 'Blend the sauce.'],
      categories: ['dinner'],
      tags: ['mexican', 'chicken'],
    });

    expect(html).toContain('Chicken tinga tacos');
    expect(html).toMatch(/Home<\/a>/);
    expect(html).toMatch(/>Dinner<\/a>/);
    expect(html).toContain('Simmer the chicken.');
    expect(html).toContain('3 ripe tomatoes, quartered');
    expect(html).toContain('Mexican');
    expect(html).toContain('Chicken');
  });

  it('shows stored Category names on the chips, and the first in curated order in the breadcrumb', async () => {
    const { html } = await renderRecipe({ title: 'Dip', categories: ['snacks-and-sides', 'lunch'] });
    const [, breadcrumb] = html.match(/<nav aria-label="Breadcrumb"[^>]*>(.*?)<\/nav>/)!;
    expect(breadcrumb).toMatch(/Home<\/a> \/ <a href="[^"]*\/categories\/lunch\/">Lunch<\/a> \/ Dip$/);
    const chips = [...html.matchAll(/<a class="chip chip-lg" href="[^"]*(\/categories\/[^"]*)">([^<]*)<\/a>/g)];
    expect(chips.map(([, href, name]) => [href, name])).toEqual([
      ['/categories/lunch/', 'Lunch'],
      ['/categories/snacks-and-sides/', 'Snacks &amp; sides'],
    ]);
  });

  it('links a Tag chip to its canonical lowercase Tag Slug and shows its display name', async () => {
    const { html } = await renderRecipe({ tags: ['Make-Ahead'] });
    expect(html).toMatch(/<a class="chip chip-lg" href="[^"]*\/tags\/make-ahead\/"[^>]*>Make Ahead<\/a>/);
  });

  it('renders a colon-suffixed Ingredient line as a heading', async () => {
    const { html } = await renderRecipe({ ingredients: ['For the sauce:', '1 tomato'] });
    expect(html).toMatch(/<li class="ing-h"[^>]*>For the sauce:<\/li>/);
    expect(html).not.toMatch(/<li class="ing-h"[^>]*>1 tomato<\/li>/);
  });

  it('renders Steps numbered and each in its own list item', async () => {
    const { html } = await renderRecipe({ steps: ['First step.', 'Second step.', 'Third step.'] });
    const matches = html.match(/<li value="\d"[^>]*>/g) ?? [];
    expect(matches.length).toBe(3);
    expect(html).toContain('First step.');
    expect(html).toContain('Third step.');
  });

  it('renders a colon-suffixed step as a Sub-heading', async () => {
    const { html } = await renderRecipe({ steps: ['For the sauce:', 'Blend.'] });
    expect(html).toMatch(/<li class="steps-h"[^>]*><span[^>]*>For the sauce:<\/span>/);
    expect(html).toMatch(/<li value="1"[^>]*><label[^>]*><input[^>]*><\/label><span[^>]*>Blend\.<\/span>/);
  });

  it('renders every checkbox unticked', async () => {
    const { html } = await renderRecipe({ ingredients: ['1 egg'], steps: ['Boil.'] });
    const boxes = html.match(/<input type="checkbox"[^>]*>/g) ?? [];
    expect(boxes.length).toBe(2);
    expect(boxes.join('')).not.toMatch(/ checked/);
  });

  it('omits the Notes section entirely when there are no Notes', async () => {
    const { html } = await renderRecipe({ notes: null });
    expect(html).not.toContain('Notes');
  });

  it('renders the Notes section when Notes are recorded', async () => {
    const { html } = await renderRecipe({ notes: 'Keeps for three days.' });
    expect(html).toContain('Notes');
    expect(html).toContain('Keeps for three days.');
  });

  it('renders prep time, cook time and servings when recorded', async () => {
    const { html } = await renderRecipe({ prepMinutes: 15, cookMinutes: 30, servings: 4 });
    expect(html).toContain('15 min');
    expect(html).toContain('30 min');
    expect(html).toMatch(/Serves<\/span>[^<]*<strong[^>]*>4<\/strong>/);
  });

  it('renders no empty labels or dangling separators when no times or servings are recorded', async () => {
    const { html } = await renderRecipe({ prepMinutes: null, cookMinutes: null, servings: null });
    expect(html).not.toContain('Prep');
    expect(html).not.toContain('Cook');
    expect(html).not.toContain('Serves');
  });

  it('omits the Tags row when a Recipe carries no Tags', async () => {
    const { html } = await renderRecipe({ tags: [] });
    expect(html).not.toContain('Tags');
  });

  it('renders the initial-letter placeholder tile, coloured from a hash of the title', async () => {
    const { html, recipe } = await renderRecipe({ title: 'Miso salmon' });
    const tile = placeholderTile(recipe.title);
    expect(html).toContain(`background:${tile.bg}`);
    expect(html).toContain('>M<');
  });

  it('shows the Hero Photo, described by the title, with the script that hides it if it fails', async () => {
    const { html } = await renderRecipe({
      title: 'Miso salmon', hero: { path: 'abc', originalPath: 'def.jpg', crop: { x: 0, y: 0, width: 1, height: 1 } },
    });
    expect(html).toMatch(/<img[^>]*src="[^"]*\/recipe-photos\/abc-1200\.jpg"[^>]*alt="Miso salmon"/);
    expect(html).toContain(HIDE_FAILED_PHOTOS);
  });

  it('links only to Published, non-Archived Recipes, showing other targets as plain words', async () => {
    const others = [
      makeRecipe({ slug: 'salsa' }),
      makeRecipe({ slug: 'draft', status: 'draft' }),
      makeRecipe({ slug: 'archived', archivedAt: '2026-01-01T00:00:00.000Z' }),
    ];
    const { html } = await renderRecipe({ notes: 'With [salsa](salsa), [soup](draft), [stew](archived) or [bread](gone).' }, others);

    const notes = html.match(/<p class="recipe-notes-text"[^>]*>(.*?)<\/p>/)![1];
    expect(notes).toBe(`With <a href="${withBase('/recipes/salsa/')}">salsa</a>, soup, stew or bread.`);
  });
});
