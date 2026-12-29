import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { anonClient, serviceClient, signedInClient } from './harness';

const run = crypto.randomUUID().slice(0, 8);
const svc = serviceClient();
const TAG = `save-${run}-tag`;

const payload = (name: string, extra: object = {}) => ({
  slug: `save-${run}-${name}`,
  title: name,
  ingredients: ['x'],
  steps: ['y'],
  categories: ['dinner'],
  tags: [{ slug: TAG, name: 'First Name' }],
  prep_minutes: 5,
  cook_minutes: null,
  servings: 2,
  notes: null,
  status: 'published',
  ...extra,
});

let admin: SupabaseClient;
let adminId: string;

beforeAll(async () => {
  ({ client: admin, userId: adminId } = await signedInClient());
});

afterAll(async () => {
  await svc.from('recipes').delete().like('slug', `save-${run}-%`);
  await svc.from('tags').delete().like('slug', `save-${run}-%`);
  if (adminId) await svc.auth.admin.deleteUser(adminId);
});

const stored = (slug: string) =>
  svc.from('recipes').select('prep_minutes,servings,recipe_categories(category_slug),recipe_tags(tags(slug,name))').eq('slug', slug);

describe('save_recipe', () => {
  it('stores the Recipe with its Categories and Tags, and an existing Tag keeps its name', async () => {
    expect((await admin.rpc('save_recipe', { recipe: payload('one') })).error).toBeNull();
    const second = await admin.rpc('save_recipe', { recipe: payload('two', { tags: [{ slug: TAG, name: 'Other' }] }) });
    expect(second.error).toBeNull();

    expect((await stored(`save-${run}-two`)).data).toEqual([
      {
        prep_minutes: 5,
        servings: 2,
        recipe_categories: [{ category_slug: 'dinner' }],
        recipe_tags: [{ tags: { slug: TAG, name: 'First Name' } }],
      },
    ]);
  });

  it('numbers a collision with an Archived Recipe', async () => {
    await admin.rpc('save_recipe', { recipe: payload('old') });
    await admin.from('recipes').update({ archived_at: new Date().toISOString() }).eq('slug', `save-${run}-old`);

    const { data } = await admin.rpc('save_recipe', { recipe: payload('old') });
    expect(data).toBe(`save-${run}-old-2`);
  });

  it.each([
    ['an unknown Category', { categories: ['no-such'] }],
    ['no Category', { categories: [] }],
    ['no ingredient', { ingredients: [] }],
    ['no step', { steps: [] }],
  ])('leaves nothing behind when refused for %s', async (_case, extra) => {
    const tag = `save-${run}-orphan`;
    const { error } = await admin.rpc('save_recipe', {
      recipe: payload('bad', { tags: [{ slug: tag, name: 'o' }], ...extra }),
    });

    expect(error).not.toBeNull();
    expect((await stored(`save-${run}-bad`)).data).toEqual([]);
    expect((await svc.from('tags').select('slug').eq('slug', tag)).data).toEqual([]);
  });

  it('refuses an anonymous caller', async () => {
    const { error } = await anonClient().rpc('save_recipe', { recipe: payload('anon') });

    expect(error?.code).toBe('42501');
    expect((await stored(`save-${run}-anon`)).data).toEqual([]);
  });
});

describe('update_recipe', () => {
  const update = (client: SupabaseClient, name: string, extra: object) =>
    client.rpc('update_recipe', { target_slug: `save-${run}-${name}`, recipe: payload(name, extra) });

  it.each([
    ['an unknown Category', { categories: ['no-such'] }],
    ['no Category', { categories: [] }],
    ['no ingredient', { ingredients: [] }],
    ['no step', { steps: [] }],
  ])('changes nothing when refused for %s', async (_case, extra) => {
    const name = `keep-${crypto.randomUUID().slice(0, 8)}`;
    await admin.rpc('save_recipe', { recipe: payload(name) });
    const before = (await stored(`save-${run}-${name}`)).data;

    const { error } = await update(admin, name, { prep_minutes: 99, tags: [], ...extra });

    expect(error).not.toBeNull();
    expect((await stored(`save-${run}-${name}`)).data).toEqual(before);
  });

  it('refuses an anonymous caller', async () => {
    await admin.rpc('save_recipe', { recipe: payload('mine') });

    const { error } = await update(anonClient(), 'mine', { servings: 9 });

    expect(error?.code).toBe('42501');
    expect((await stored(`save-${run}-mine`)).data).toMatchObject([{ servings: 2 }]);
  });
});
