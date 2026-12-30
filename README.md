# De Re Coquinaria

On the subject of cooking.

A recipe site for me and my girlfriend, created to solve the age-old question of "What's for dinner".
Tailored to our taste buds.

Live site: https://f-jooste.github.io/de-re-coquinaria/

Status: Recipes live in Supabase and Admins write them in the browser. No Hero Photos yet.

## What's here

A nightly build (03:00 SAST, also run on every push to `main`) reads every Published Recipe
from Supabase and renders static pages: one per Recipe, plus the Category, Tag, home,
all-Recipes and 404 pages. It deploys to GitHub Pages. Search runs client-side against a
Fuse.js index built from the same data. Every internal link goes through the base-path helper
(`src/lib/base-path.ts`); a lint script fails the build on a hardcoded internal path, because
that's what keeps a later host move a config change instead of a rewrite.

The build reads through the `RecipeSource` interface (`src/lib/recipe-source.ts`). Everything an
Admin does in the browser goes through `RecipeStore` (`src/lib/recipe-store.ts`).

## Admin features

- Log in and out with email and password
- Request a password reset from the login page
- Set a password from an invitation or reset email (`/set-password/`)
- Add and edit Recipes, saved as Draft or Published
- Archive, restore and delete forever
- Live View on the Recipe page and All recipes, including Drafts (labelled) and Recipes
  too new to have a built page

Visitors see changes after the next build, as do the home, Category and Tag pages and search. Why:
[ADR 0005](docs/adr/0005-live-view-over-rebuild-on-save.md).

Not built yet: Hero Photo upload, and switching on invitation emails on the live site (#14).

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
