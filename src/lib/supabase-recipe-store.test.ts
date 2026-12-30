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
