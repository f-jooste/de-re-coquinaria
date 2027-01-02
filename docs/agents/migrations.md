# Migrations

The commands and when to push are in the README, under Migrations. Why a person starts the push: `docs/adr/0008-a-person-pushes-migrations.md`.

## Pushing to the hosted project

Push only after the maintainer's explicit OK, given for that push. An earlier OK does not carry over. The same goes for `supabase migration repair --linked` and any SQL that writes to the hosted database. Reading, including the dry run, needs no OK.

Before asking:

1. Confirm that the migration is needed: the hosted database does not have the change yet.
2. Apply it locally and run the database tests, with `npm run test:rls`.
3. Do the dry run. If it lists a migration you did not expect, stop and report it.

Then tell the maintainer:

- every pending migration, and what each one changes
- anything that deletes or alters data, or that depends on when the site is deployed
- the choice: they run the command in a terminal (give the exact command), or they tell you to run it

If told to run it, do the dry run again right before pushing, and push only if the list is the one they approved. Afterwards, check that the change is there and report it.

## Local database

Never reset it to get past a migration error without asking: it may hold the maintainer's data. "Remote migration versions not found in local migrations directory" usually means that another branch's migration was applied. Do not follow the CLI's suggestion to mark it as reverted: the change would still be in the database.
