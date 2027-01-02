// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rls-env-'));
});

afterEach(() => rmSync(dir, { recursive: true }));

// Runs the script with `npx` and the test command replaced by stand-ins that log their calls.
function run({ statusExit = 0, migrateExit = 0, testExit = 0 } = {}) {
  const log = join(dir, 'log');
  const stub = (name: string, body: string) => {
    writeFileSync(join(dir, name), `#!/bin/sh\necho "${name} $*" >> "${log}"\n${body}\n`);
    chmodSync(join(dir, name), 0o755);
  };
  stub('npx', `case "$2" in
  status) echo 'API_URL="http://local"'; exit ${statusExit};;
  migration) exit ${migrateExit};;
esac`);
  stub('run-tests', `echo "url $SUPABASE_URL" >> "${log}"; exit ${testExit}`);
  const { status } = spawnSync(process.execPath, [join(import.meta.dirname, 'rls-env.mjs'), 'run-tests', 'one.test.ts'], {
    env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}` },
  });
  return { status, calls: readFileSync(log, 'utf8').trim().split('\n') };
}

const STATUS = 'npx supabase status -o env';
const MIGRATE = 'npx supabase migration up --local';

describe('rls-env', () => {
  it('applies pending local migrations, then runs the command against the local database', () => {
    expect(run()).toEqual({ status: 0, calls: [STATUS, MIGRATE, 'run-tests one.test.ts', 'url http://local'] });
  });

  it('fails without running the command when a migration fails', () => {
    expect(run({ migrateExit: 1 })).toEqual({ status: 1, calls: [STATUS, MIGRATE] });
  });

  it('stops before migrating when local Supabase is not running', () => {
    expect(run({ statusExit: 1 })).toEqual({ status: 1, calls: [STATUS] });
  });

  it('passes on the exit code of the command', () => {
    expect(run({ testExit: 3 }).status).toBe(3);
  });
});
