import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anonClient, runSqlAs, serviceClient, signedInClient } from './harness';

const svc = serviceClient();

const feedback = (extra: object = {}) => ({
  type: 'bug',
  areas: ['Recipes', 'Search & browsing'],
  title: 'Steps are cut off',
  wanted: 'See every step.',
  context: 'Cooking from my phone.',
  ...extra,
});

let admin: Awaited<ReturnType<typeof signedInClient>>;

beforeAll(async () => {
  admin = await signedInClient();
});

afterAll(async () => {
  if (admin) await svc.auth.admin.deleteUser(admin.userId);
});

const send = (payload: unknown) => admin.client.rpc('send_feedback', { feedback: payload });

describe('send_feedback', () => {
  // The local database has no GitHub token in Vault. Getting that far also shows the input was accepted.
  it.each(['bug', 'feature request'])('sends nothing and fails without a GitHub token, for a %s', async (type) => {
    const { error } = await send(feedback({ type }));
    expect(error?.message).toContain('no GitHub token');
  });

  it.each(['Recipes', 'Hero Photos', 'Search & browsing', 'Categories & Tags', 'Look and feel', 'Other'])(
    'accepts the area "%s"',
    async (area) => {
      const { error } = await send(feedback({ areas: [area] }));
      expect(error?.message).toContain('no GitHub token');
    },
  );

  it.each([
    ['nothing', null],
    ['an unknown type', feedback({ type: 'improvement' })],
    ['no type', feedback({ type: undefined })],
    ['no area', feedback({ areas: [] })],
    ['missing areas', feedback({ areas: undefined })],
    ['an unknown area', feedback({ areas: ['Recipes', 'Payments'] })],
    ['the area "Log in"', feedback({ areas: ['Recipes', 'Log in'] })],
    ['areas that are not a list', feedback({ areas: 'Recipes' })],
    ['an area given twice', feedback({ areas: ['Recipes', 'Other', 'Recipes'] })],
    ['a title that is not text', feedback({ title: 5 })],
    ['a wish that is not text', feedback({ wanted: ['See every step.'] })],
    ['a context that is not text', feedback({ context: { text: 'x' } })],
    ['no title', feedback({ title: undefined })],
    ['a blank title', feedback({ title: ' \n' })],
    ['a title too long for GitHub', feedback({ title: 'x'.repeat(257) })],
    ['a blank wish', feedback({ wanted: ' ' })],
    ['an endless wish', feedback({ wanted: 'x'.repeat(10001) })],
    ['a missing context', feedback({ context: null })],
    ['an endless context', feedback({ context: 'x'.repeat(10001) })],
  ])('rejects %s', async (_, payload) => {
    expect((await send(payload)).error?.code).toBe('23514');
  });

  it.each([
    ['anonymous', anonClient],
    ['service-role', serviceClient],
  ])('refuses an %s caller', async (_, client) => {
    expect((await client().rpc('send_feedback', { feedback: feedback() })).error?.code).toBe('42501');
  });
});

describe('the GitHub token for Feedback', () => {
  // Vault isn't exposed by the API, so this asks the database itself.
  it.each(['anon', 'authenticated'] as const)('cannot be read as %s', (role) => {
    const { ok, output } = runSqlAs(role, "perform * from vault.decrypted_secrets where name = 'github_issues_token'");
    expect(ok).toBe(false);
    expect(output).toContain('permission denied');
  });
});
