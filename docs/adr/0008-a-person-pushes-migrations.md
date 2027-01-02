# A person pushes migrations to the hosted project

Migrations used to be pasted into the Supabase SQL editor. Nothing recorded that, so the hosted
project's history fell behind its database, and a missed file would have gone unnoticed. They now go
in with `supabase db push`, which applies what is pending, in order, and records it. A person starts
it from a terminal, after a dry run. A coding agent may run it only with an OK for that push.

## Considered options

- **Push from CI on merge**: nothing to remember, but GitHub would hold credentials that can change
  live data, and nobody would be watching when a migration fails. It also runs at a fixed moment. A
  new Category can go in before the merge, but removing a Feedback Area had to wait until the new
  site was live.
- **Keep pasting SQL**: no setup, but the faults above stay.

## Consequences

- Someone has to remember to push. Until then the site may run against an older database.
- SQL run by hand must be recorded with `supabase migration repair`, or the next push runs it again.
- Pushing from CI can still be added later, as it is the same command.
