import { AuthApiError, AuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { SupabaseRecipeStore } from './supabase-recipe-store';

// Errors a local Supabase cannot be made to give on demand, so auth is stubbed.
const answering = (error: Error | null) =>
  new SupabaseRecipeStore({ auth: { resetPasswordForEmail: async () => ({ error }) } } as unknown as SupabaseClient);

describe('SupabaseRecipeStore: requesting a password reset', () => {
  it.each([
    ['no error', null, 'sent'],
    // Only an address with an account can reach the email limit.
    ['the email rate limit', new AuthApiError('limit', 429, 'over_email_send_rate_limit'), 'sent'],
    ['no connection', new AuthRetryableFetchError('offline', 0), 'unavailable'],
  ])('answers for %s', async (_, error, result) => {
    expect(await answering(error).requestPasswordReset('admin@example.test')).toBe(result);
  });
});

describe('SupabaseRecipeStore: saving a photo when something fails', () => {
  const recipe = {
    title: 'Soup', ingredients: ['x'], steps: ['y'], categories: ['dinner'], tags: [],
    prepMinutes: null, cookMinutes: null, servings: null, notes: null, status: 'draft' as const,
  };
  const blob = new Blob(['x'], { type: 'image/jpeg' });
  const photo = { large: blob, small: blob, original: blob, crop: { x: 0, y: 0, width: 1, height: 1 } };

  // Records the files that reached storage and were not removed, and whether the Recipe was written.
  function stubbed({ failUpload = -1, writeError = null as { code: string } | null } = {}) {
    const files = new Set<string>();
    let uploads = 0;
    let written = false;
    const client = {
      storage: {
        from: (bucket: string) => ({
          upload: async (name: string) => {
            if (uploads++ === failUpload) return { error: new Error('offline') };
            files.add(`${bucket}/${name}`);
            return { error: null };
          },
          remove: async (names: string[]) => {
            names.forEach((name) => files.delete(`${bucket}/${name}`));
            return { error: null };
          },
        }),
      },
      rpc: async () => {
        written = true;
        return { data: writeError ? null : 'soup', error: writeError };
      },
    };
    return { store: new SupabaseRecipeStore(client as unknown as SupabaseClient), files, written: () => written };
  }

  it.each([0, 1, 2])('writes no Recipe and removes the other files when upload %i fails', async (failUpload) => {
    const { store, files, written } = stubbed({ failUpload });

    expect(await store.save(recipe, photo)).toEqual({ ok: false });
    expect(written()).toBe(false);
    expect([...files]).toEqual([]);
  });

  it('removes the files when the database refuses the Recipe', async () => {
    const { store, files } = stubbed({ writeError: { code: '23514' } });

    expect(await store.save(recipe, photo)).toEqual({ ok: false });
    expect([...files]).toEqual([]);
  });

  // The Recipe may have been written before the connection dropped.
  it('keeps the files when the answer to the write is lost', async () => {
    const { store, files } = stubbed({ writeError: { code: '' } });

    expect(await store.save(recipe, photo)).toEqual({ ok: false });
    expect(files.size).toBe(3);
  });
});

describe('SupabaseRecipeStore: cleaning up old photo files', () => {
  const recipe = {
    title: 'Soup', ingredients: ['x'], steps: ['y'], categories: ['dinner'], tags: [],
    prepMinutes: null, cookMinutes: null, servings: null, notes: null, status: 'draft' as const,
  };
  const blob = new Blob(['x'], { type: 'image/jpeg' });
  const photo = { large: blob, small: blob, original: blob, crop: { x: 0, y: 0, width: 1, height: 1 } };
  const old = { slug: 'soup', hero_path: 'old', hero_original_path: 'old.jpg' };
  const OLD_FILES = ['recipe-originals/old.jpg', 'recipe-photos/old-1200.jpg', 'recipe-photos/old-400.jpg'];

  // A Recipe with a photo, on a server where the named things fail.
  function stubbed({ writeError = null as { code: string } | null, failRemove = false, failRead = false } = {}) {
    const files = new Set(OLD_FILES);
    let row: Record<string, unknown> = old;
    let lost: { landed: boolean } | null = null;
    const loseNextWrite = (landed: boolean) => void (lost = { landed });
    const answer = (data: unknown) => ({ data, error: null });
    const query = {
      select: () => query,
      delete: () => query,
      eq: () => query,
      not: () => query,
      overrideTypes: () => query,
      maybeSingle: () => ({ overrideTypes: async () => (failRead ? { data: null, error: new Error('offline') } : answer(row)) }),
      then: (resolve: (value: unknown) => void) => resolve(answer([old])),
    };
    const client = {
      from: () => query,
      storage: {
        from: (bucket: string) => ({
          upload: async (name: string) => {
            files.add(`${bucket}/${name}`);
            return { error: null };
          },
          remove: async (names: string[]) => {
            if (failRemove) throw new Error('offline');
            names.forEach((name) => files.delete(`${bucket}/${name}`));
            return { error: null };
          },
        }),
      },
      rpc: async (_fn: string, args: { recipe: Record<string, unknown> }) => {
        const error = lost ? { code: '' } : writeError;
        if (lost ? lost.landed : !writeError) row = { ...row, ...args.recipe };
        lost = null;
        return { data: error ? null : 'soup', error };
      },
    };
    return { store: new SupabaseRecipeStore(client as unknown as SupabaseClient), files, loseNextWrite };
  }

  it.each([
    ['refused', '23514'],
    // It may or may not have been written.
    ['lost', ''],
  ])('keeps the old files when the write is %s', async (_, code) => {
    const { store, files } = stubbed({ writeError: { code } });

    expect(await store.update('soup', recipe, null)).toEqual({ ok: false });
    expect([...files].sort()).toEqual(OLD_FILES);
    expect(await store.update('soup', recipe, photo)).toEqual({ ok: false });
    expect([...files]).toEqual(expect.arrayContaining(OLD_FILES));
  });

  it.each([
    ['landed', true],
    ['did not land', false],
  ])('deletes the replaced files on a retry, after a write whose lost answer %s', async (_, landed) => {
    const { store, files, loseNextWrite } = stubbed();
    loseNextWrite(landed);
    expect(await store.update('soup', recipe, photo)).toEqual({ ok: false });
    expect([...files]).toEqual(expect.arrayContaining(OLD_FILES));

    expect(await store.update('soup', recipe, photo)).toEqual({ ok: true, slug: 'soup' });

    for (const file of OLD_FILES) expect(files).not.toContain(file);
    // The retry's three, and the lost attempt's if it never landed: nothing names them, but nothing says so either.
    expect(files.size).toBe(landed ? 3 : 6);
  });

  it('changes nothing when the old files cannot be looked up', async () => {
    const { store, files } = stubbed({ failRead: true });

    expect(await store.update('soup', recipe, photo)).toEqual({ ok: false });
    expect([...files].sort()).toEqual(OLD_FILES);
  });

  it('still succeeds when only deleting them fails', async () => {
    const { store } = stubbed({ failRemove: true });

    expect(await store.update('soup', recipe, photo)).toEqual({ ok: true, slug: 'soup' });
    expect(await store.update('soup', recipe, null)).toEqual({ ok: true, slug: 'soup' });
    expect(await store.deleteForever('soup')).toBe(true);
  });
});

describe('SupabaseRecipeStore: saving an adjusted crop when something fails', () => {
  const recipe = {
    title: 'Soup', ingredients: ['x'], steps: ['y'], categories: ['dinner'], tags: [],
    prepMinutes: null, cookMinutes: null, servings: null, notes: null, status: 'draft' as const,
  };
  const blob = new Blob(['x'], { type: 'image/jpeg' });
  const recrop = { large: blob, small: blob, crop: { x: 0, y: 0, width: 1, height: 1 } };
  const old = ['recipe-photos/old-1200.jpg', 'recipe-photos/old-400.jpg', 'recipe-originals/old.jpg'];

  function stubbed({ writeError = null as { code: string } | null, failRemove = false } = {}) {
    const files = new Set(old);
    const row = { hero_path: 'old', hero_original_path: 'old.jpg' };
    const client = {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => ({ overrideTypes: async () => ({ data: row, error: null }) }) }) }) }),
      storage: {
        from: (bucket: string) => ({
          upload: async (name: string) => {
            files.add(`${bucket}/${name}`);
            return { error: null };
          },
          remove: async (names: string[]) => {
            if (failRemove) throw new Error('offline');
            names.forEach((name) => files.delete(`${bucket}/${name}`));
            return { error: null };
          },
        }),
      },
      rpc: async () => ({ data: writeError ? null : 'soup', error: writeError }),
    };
    return { store: new SupabaseRecipeStore(client as unknown as SupabaseClient), files };
  }

  it('keeps the old crops, and removes the new ones, when the database refuses the Recipe', async () => {
    const { store, files } = stubbed({ writeError: { code: '23514' } });

    expect(await store.update('soup', recipe, recrop)).toEqual({ ok: false });
    expect([...files]).toEqual(old);
  });

  it('keeps the old crops when the answer to the write is lost', async () => {
    const { store, files } = stubbed({ writeError: { code: '' } });

    expect(await store.update('soup', recipe, recrop)).toEqual({ ok: false });
    expect(files.size).toBe(5);
  });

  it('still succeeds when only deleting the old crops fails', async () => {
    const { store } = stubbed({ failRemove: true });

    expect(await store.update('soup', recipe, recrop)).toEqual({ ok: true, slug: 'soup' });
  });
});

// Real sending would file a GitHub issue, so the database's answer is stubbed.
describe('SupabaseRecipeStore: sending Feedback', () => {
  const feedback = {
    type: 'bug' as const, areas: ['Recipes' as const], title: 'Cut off', wanted: 'See it all.', context: 'On my phone.',
  };
  const answering = (error: { code: string } | null) =>
    new SupabaseRecipeStore({ rpc: async () => ({ data: null, error }) } as unknown as SupabaseClient);

  it.each([
    ['accepted', null, true],
    ['refused', { code: 'P0001' }, false],
    ['lost', { code: '' }, false],
  ])('answers whether it was sent when it is %s', async (_, error, sent) => {
    expect(await answering(error).sendFeedback(feedback)).toBe(sent);
  });
});
