import { expect, it } from 'vitest';
import { anonClient } from './harness';

it('a Visitor reads the seven Categories in curated order, Sauces last', async () => {
  // Leaves out Categories left behind by a crashed run of the other suites.
  const { data, error } = await anonClient()
    .from('categories').select('name').not('slug', 'like', 'rls-%').order('sort_order');
  expect(error).toBeNull();
  expect(data?.map(({ name }) => name)).toEqual([
    'Drinks', 'Breakfast', 'Lunch', 'Dinner', 'Desserts', 'Snacks & sides', 'Sauces',
  ]);
});
