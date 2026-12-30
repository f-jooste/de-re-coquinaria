# Supabase triggers the nightly build

The nightly build should start at 03:00 SAST, but GitHub's `schedule` event is best effort and
ran 5 to 19 hours late every night in late December 2026. GitHub Actions still builds and deploys;
Supabase now decides when. From 03:00 SAST, `pg_cron` checks every 5 minutes, through `pg_net`,
whether a build of `main` started since 03:00 has succeeded. If none has, and none is queued or
running, it triggers the Build workflow. If GitHub is down, the build therefore starts soon after
it recovers.

## Considered options

- **Move the GitHub cron earlier**: the delay varies by hours, so no offset lands on 03:00.
- **Cloudflare Worker cron**: independent of Supabase, but another account and deploy to maintain.
- **cron-job.org**: least setup, but a third party holds a GitHub token and the schedule is not in
  the repo.

## Consequences

- Retries have no cutoff, but stop after 3 failed builds in a night, so a broken `main` does not
  rebuild all day. Triggers GitHub never accepted do not count.
- GitHub's own schedule stays as a backup for a paused Supabase project or a dead token. It builds
  only if that night's build has not succeeded, and still makes the keepalive commit.
- Supabase Vault holds a GitHub token limited to this repo's Actions. It has no expiry: there is no
  alert for a missed build, so an expired token would go unnoticed.
- A database without the token, such as a local or CI one, triggers nothing.
