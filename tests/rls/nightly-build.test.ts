import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anonClient, runSqlAs, serviceClient, signedInClient } from './harness';

const svc = serviceClient();

// 05:00 SAST; the night began at 01:00 UTC.
const NOW = '2027-01-10T03:00:00Z';

const run = (status: string, conclusion: string | null = null, extra: object = {}) => ({
  status,
  conclusion,
  head_branch: 'main',
  event: 'workflow_dispatch',
  created_at: '2027-01-10T01:00:05Z',
  ...extra,
});

const decide = async (answer: object | null, at = NOW) => {
  const { data, error } = await svc.rpc('nightly_build_decision', { at_time: at, answer });
  expect(error).toBeNull();
  return data;
};

describe('nightly_build_decision', () => {
  it('triggers when nothing has run since 03:00', async () => {
    expect(await decide({ workflow_runs: [] })).toBe('trigger');
  });

  it.each(['queued', 'in_progress', 'waiting', 'pending', 'requested'])('waits while a run is %s', async (status) => {
    expect(await decide({ workflow_runs: [run(status)] })).toBe('wait');
  });

  it.each(['workflow_dispatch', 'push'])('is done after a successful %s build', async (event) => {
    expect(await decide({ workflow_runs: [run('completed', 'success', { event })] })).toBe('done');
  });

  it('is done when a success follows a failure', async () => {
    const answer = { workflow_runs: [run('completed', 'success'), run('completed', 'failure')] };
    expect(await decide(answer)).toBe('done');
  });

  it.each([
    [1, 'trigger'],
    [2, 'trigger'],
    [3, 'given up'],
    [4, 'given up'],
  ])('after %i failures: %s', async (n, outcome) => {
    const workflow_runs = Array.from({ length: n }, () => run('completed', 'failure'));
    expect(await decide({ workflow_runs })).toBe(outcome);
  });

  it('waits on a running build after 3 failures', async () => {
    const workflow_runs = [run('in_progress'), ...Array.from({ length: 3 }, () => run('completed', 'failure'))];
    expect(await decide({ workflow_runs })).toBe('wait');
  });

  it('does not count cancelled runs as failures', async () => {
    const workflow_runs = [
      run('completed', 'failure'),
      run('completed', 'failure'),
      run('completed', 'cancelled'),
    ];
    expect(await decide({ workflow_runs })).toBe('trigger');
  });

  it.each([
    ['before 03:00', { created_at: '2027-01-10T00:59:59Z' }],
    ['on another branch', { head_branch: 'task/x' }],
  ])('ignores runs %s', async (_, extra) => {
    expect(await decide({ workflow_runs: [run('completed', 'success', extra)] })).toBe('trigger');
  });

  it('counts a time just before 03:00 as the previous night', async () => {
    const workflow_runs = [run('completed', 'success', { created_at: '2027-01-09T01:00:05Z' })];
    expect(await decide({ workflow_runs }, '2027-01-10T00:59:00Z')).toBe('done');
    expect(await decide({ workflow_runs }, '2027-01-10T01:00:00Z')).toBe('trigger');
  });

  it.each([
    ['GitHub is unreachable', null],
    ['GitHub answers with an error', { message: 'Bad credentials', status: '401' }],
  ])('triggers when %s', async (_, answer) => {
    expect(await decide(answer)).toBe('trigger');
  });
});

const FUNCTIONS: [string, object?][] = [
  ['nightly_build_night', { at_time: NOW }],
  ['nightly_build_decision', { at_time: NOW, answer: null }],
  ['nightly_build_workflow_url'],
  ['trigger_nightly_build'],
  ['check_nightly_build'],
  ['handle_nightly_build_answer'],
];

// The local database has no GitHub token in Vault.
describe('without a GitHub token', () => {
  it.each(['trigger_nightly_build', 'check_nightly_build'])('%s sends nothing and raises no error', async (fn) => {
    const { data, error } = await svc.rpc(fn);
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it('handle_nightly_build_answer raises no error', async () => {
    expect((await svc.rpc('handle_nightly_build_answer')).error).toBeNull();
  });
});

describe('access to the nightly build', () => {
  let admin: Awaited<ReturnType<typeof signedInClient>>;

  beforeAll(async () => {
    admin = await signedInClient();
  });

  afterAll(async () => {
    if (admin) await svc.auth.admin.deleteUser(admin.userId);
  });

  // Vault isn't exposed by the API, so this asks the database itself.
  const readToken = 'perform * from vault.decrypted_secrets';

  it('lets the database owner read the token from Vault', () => {
    expect(runSqlAs('postgres', readToken)).toEqual({ ok: true, output: expect.any(String) });
  });

  describe.each([
    ['anon', () => anonClient()],
    ['authenticated', () => admin.client],
  ] as const)('as %s', (role, client) => {
    it.each(FUNCTIONS)('cannot call %s', async (fn, args) => {
      expect((await client().rpc(fn, args)).error?.code).toBe('42501');
    });

    it('cannot read or write the nightly_build table', async () => {
      expect((await client().from('nightly_build').select()).error?.code).toBe('42501');
      expect((await client().from('nightly_build').update({ done_night: NOW }).eq('id', true)).error?.code).toBe('42501');
    });

    it('cannot read the token from Vault', () => {
      const { ok, output } = runSqlAs(role, readToken);
      expect(ok).toBe(false);
      expect(output).toContain('permission denied');
    });
  });
});
