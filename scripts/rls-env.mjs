// Applies pending local migrations, then runs a command with the local Supabase URL and keys in its environment.
import { execFileSync, spawnSync } from 'node:child_process';

const out = execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf8' });
const env = Object.fromEntries(
  out.split('\n').map((l) => l.match(/^(\w+)="?(.*?)"?$/)).filter(Boolean).map((m) => [m[1], m[2]]),
);

const migrated = spawnSync('npx', ['supabase', 'migration', 'up', '--local'], { stdio: 'inherit' });
if (migrated.status !== 0) {
  console.error('\nLocal migrations were not applied, so the tests did not run.');
  process.exit(1);
}

const [cmd, ...args] = process.argv.slice(2);
const r = spawnSync(cmd, args, {
  stdio: 'inherit',
  env: {
    ...process.env,
    SUPABASE_URL: env.API_URL,
    SUPABASE_ANON_KEY: env.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: env.SERVICE_ROLE_KEY,
  },
});
process.exit(r.status ?? 1);
