import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { anonClient, serviceClient, signedInClient } from './harness';

const svc = serviceClient();
const anon = anonClient();
const name = `rls-${crypto.randomUUID()}.jpg`;
const added = `rls-${crypto.randomUUID()}.jpg`;
const BUCKETS = ['recipe-photos', 'recipe-originals'] as const;

const jpeg = (text: string) => new Blob([text], { type: 'image/jpeg' });
const upload = (client: SupabaseClient, bucket: string, file: string, text: string, upsert = false) =>
  client.storage.from(bucket).upload(file, jpeg(text), { contentType: 'image/jpeg', upsert });
const textOf = async (client: SupabaseClient, bucket: string, file: string) =>
  (await client.storage.from(bucket).download(file)).data?.text();
const publicUrl = (bucket: string) => anon.storage.from(bucket).getPublicUrl(name).data.publicUrl;

let admin: SupabaseClient;
let adminId: string;

beforeAll(async () => {
  ({ client: admin, userId: adminId } = await signedInClient());
  for (const bucket of BUCKETS) {
    const { error } = await upload(admin, bucket, name, 'seeded');
    if (error) throw error;
  }
});

afterAll(async () => {
  for (const bucket of BUCKETS) await svc.storage.from(bucket).remove([name, added]);
  if (adminId) await svc.auth.admin.deleteUser(adminId);
});

describe('photo files: anonymous role', () => {
  it('opens a cropped photo by its address', async () => {
    const response = await fetch(publicUrl('recipe-photos'));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('seeded');
  });

  it('cannot open an original, by address or by download', async () => {
    expect((await fetch(publicUrl('recipe-originals'))).ok).toBe(false);
    expect((await anon.storage.from('recipe-originals').download(name)).error).not.toBeNull();
    expect((await anon.storage.from('recipe-originals').createSignedUrl(name, 60)).error).not.toBeNull();
  });

  it.each(BUCKETS)('cannot list %s', async (bucket) => {
    expect((await anon.storage.from(bucket).list()).data ?? []).toEqual([]);
  });

  it.each(BUCKETS)('cannot add, overwrite or delete in %s', async (bucket) => {
    expect((await upload(anon, bucket, added, 'anon')).error).not.toBeNull();
    expect((await upload(anon, bucket, name, 'anon', true)).error).not.toBeNull();
    await anon.storage.from(bucket).remove([name]);

    // Ground truth.
    expect((await svc.storage.from(bucket).list('', { search: added })).data).toEqual([]);
    expect(await textOf(svc, bucket, name)).toBe('seeded');
  });
});

describe('photo files: authenticated role', () => {
  it.each(BUCKETS)('adds, reads, lists, overwrites and deletes in %s', async (bucket) => {
    const files = admin.storage.from(bucket);
    expect((await upload(admin, bucket, added, 'first')).error).toBeNull();
    expect((await upload(admin, bucket, added, 'second', true)).error).toBeNull();
    expect(await textOf(admin, bucket, added)).toBe('second');
    expect((await files.list('', { search: added })).data).toHaveLength(1);
    expect((await files.remove([added])).data).toHaveLength(1);
  });
});
