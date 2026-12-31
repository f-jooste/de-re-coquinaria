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
- Add, replace and remove a Recipe's Hero Photo, cropped by dragging and zooming in the browser and
  re-cropped at any time from the kept original; deleting a Recipe forever deletes its photo files
- Archive, restore and delete forever
- Live View on the Recipe page and All recipes, including Drafts (labelled) and Recipes
  too new to have a built page

Visitors see changes after the next build, as do the home, Category and Tag pages and search. Why:
[ADR 0005](docs/adr/0005-live-view-over-rebuild-on-save.md).

Not built yet: switching on invitation emails on the live site (#14).

## Supabase

The URL and publishable key are committed in `src/lib/supabase-client.ts`; row-level security is
what protects the data. Every account is an Admin, so signups must stay disabled on
the hosted project. Admin accounts are created in the Supabase dashboard. Email texts are in
`supabase/templates/` and are copied into the dashboard by hand, with sender name "De Re Coquinaria". Schema changes are in `supabase/migrations/` and must be applied to the
hosted project by hand.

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
3. Apply `supabase/migrations/20261231000000_nightly_build_trigger.sql` to the project.

A database without the token, such as a local or CI one, sends nothing.

## File structure

```
src/
├── components/     Astro and React components
├── data/recipes/   the original six Recipes as JSON, no longer read by the build
├── layouts/        BaseLayout
├── lib/            RecipeSource, RecipeStore, routing, filtering, search, validation
├── pages/          /, /recipes, /recipes/[slug], /categories/[slug], /tags/[slug],
│                   /login, /set-password, /add, /edit, /archived, 404
└── styles/         global.css

supabase/           migrations, seed, local config, email texts
tests/rls/          database tests against local Supabase
scripts/            path lint, local Supabase env for tests
```
