# De Re Coquinaria

On the subject of cooking.

A recipe site for me and my girlfriend, created to solve the age-old question of "What's for dinner".
Tailored to our taste buds.

Live site: https://f-jooste.github.io/de-re-coquinaria/

Status: Recipes live in Supabase and Admins write them in the browser.

## What's here

A nightly build (started by Supabase at 03:00 SAST, also run on every push to `main`) reads
every Published Recipe from Supabase and renders static pages: one per Recipe, plus the
Category, Tag, home, all-Recipes and 404 pages. It deploys to GitHub Pages. Search runs
client-side against a Fuse.js index built from the same data. Every internal link goes through
the base-path helper (`src/lib/base-path.ts`); a lint script fails the build on a hardcoded
internal path, because that's what keeps a later host move a config change instead of a
rewrite.

The build reads through the `RecipeSource` interface (`src/lib/recipe-source.ts`). Everything an
Admin does in the browser goes through `RecipeStore` (`src/lib/recipe-store.ts`).

## Admin features

- Log in and out with email and password
- Request a password reset from the login page
- Set a password from an invitation or reset email (`/set-password/`)
- Add and edit Recipes, saved as Draft or Published
- Add, replace and remove a Recipe's Hero Photo, cropped by dragging, zooming and rotating in the browser and
  re-cropped at any time from the kept original; deleting a Recipe forever deletes its photo files
- Archive, restore and delete forever
- Live View on the Recipe page and All recipes, including Drafts (labelled) and Recipes
  too new to have a built page
- Send Feedback (`/feedback/`): a bug report or feature request, filed as a public GitHub issue without
  a name

Visitors see changes after the next build, as do the home, Category and Tag pages and search. Why:
[ADR 0005](docs/adr/0005-live-view-over-rebuild-on-save.md).

Not built yet: switching on invitation emails on the live site (#14).

## Supabase

The URL and publishable key are committed in `src/lib/supabase-client.ts`; row-level security is
what protects the data. Every account is an Admin, so signups must stay disabled on
the hosted project. Admin accounts are created in the Supabase dashboard. Email texts are in
`supabase/templates/` and are copied into the dashboard by hand, with sender name "De Re Coquinaria". Schema changes are in `supabase/migrations/`; see [Migrations](#migrations).

GitHub's own 03:00 SAST schedule runs hours late, so it is only a backup
([ADR 0006](docs/adr/0006-supabase-triggers-the-nightly-build.md)). A scheduled run builds and
deploys only if no build of `main` started since 03:00 SAST has succeeded, or if it can't tell.

Each build's reads keep the Supabase project unpaused. Every scheduled run, whether or not it
builds, commits `.keepalive/last-build.txt`, so GitHub does not disable the schedule for repo
inactivity.

## Development

Needs Node 22.12 or later.

```
npm install
npm run dev       # uses the hosted Supabase project
npm test
npm run check
npm run lint
```

The database tests need Docker:

```
npx supabase start
npm run test:rls
```

`test:rls` first applies pending migrations to the local database, keeping its data. If one fails, the
tests do not run. If it reports migrations not found in the local directory, another branch's migration
was applied: switch to that branch, or discard the local data with `npm run db:reset`.

## Migrations

Migrations reach the hosted project with `supabase db push`, started by a person and never from CI. Why:
[ADR 0008](docs/adr/0008-a-person-pushes-migrations.md). It applies every pending migration in the
checked-out branch.

Once per clone, run `npx supabase login` and `npx supabase link`. Then, for each change:

1. `npm run test:rls` applies the migration locally and runs the database tests.
2. `npx supabase db push --linked --dry-run` lists what would be applied. Stop if it lists anything unexpected.
3. `npx supabase db push --linked` applies it.

When to push depends on the migration:

- One that adds something the new site needs goes in before the merge.
- One that removes something the live site still sends waits until the new site is live.

SQL run by hand in the dashboard is not recorded, so `db push` would run it again. Check that the hosted
project really has the change, then record it by the number that starts its file name:
`npx supabase migration repair --linked --status applied <number>`.

## Nightly build trigger

At 03:00 SAST Supabase (`pg_cron` and `pg_net`) starts the Build workflow on `main`. It then checks
every 5 minutes until that night has a successful build, and triggers again if nothing is queued or
running. It gives up after 3 failed builds. Why:
[ADR 0006](docs/adr/0006-supabase-triggers-the-nightly-build.md).

Setup, once, for the hosted project:

1. In GitHub, create a fine-grained personal access token for this repository only, with the
   Actions permission set to read and write, and no expiry. There are no alerts, so an expired
   token would go unnoticed.
2. In the Supabase SQL editor, store it in Vault under the name `github_actions_token`:
   `select vault.create_secret('<token>', 'github_actions_token');`
3. Push any pending [migrations](#migrations).

A database without the token, such as a local or CI one, sends nothing.

## Feedback

The `send_feedback` database function files Feedback as an issue on this repository, labelled `bug` or
`feature request`, plus `needs-triage` and `feedback`. It uses the synchronous `http` extension, so
that the Admin sees whether it was sent.

Setup, once, for the hosted project:

1. In GitHub, create a second fine-grained personal access token for this repository only, with the
   Issues permission set to read and write, and no expiry. Leave the build token as it is.
2. In the Supabase SQL editor, store it in Vault under the name `github_issues_token`:
   `select vault.create_secret('<token>', 'github_issues_token');` Keep it nowhere else.
3. In GitHub, create the labels `feature request` and `feedback`. The other two already exist.
4. Push any pending [migrations](#migrations).
5. On the live site, log in and send one real piece of Feedback. Check that the issue arrives with its
   three labels: GitHub drops labels without an error if the token may not set them.

To replace the token later, run
`select vault.update_secret((select id from vault.secrets where name = 'github_issues_token'), '<token>');`

A database without the token sends nothing, and the form says that it could not confirm sending.

## File structure

```
src/
├── components/     Astro and React components
├── data/recipes/   the original six Recipes as JSON, no longer read by the build
├── layouts/        BaseLayout
├── lib/            RecipeSource, RecipeStore, Feedback, routing, filtering, search, validation
├── pages/          /, /recipes, /recipes/[slug], /categories/[slug], /tags/[slug],
│                   /login, /set-password, /add, /edit, /archived, /feedback, 404
└── styles/         global.css

supabase/           migrations, seed, local config, email texts
tests/rls/          database tests against local Supabase
scripts/            path lint, local Supabase env for tests
```
