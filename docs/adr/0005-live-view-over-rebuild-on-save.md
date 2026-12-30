# Live View instead of rebuild-on-save or on-request rendering

The site is statically built and deployed nightly, but Admins need to see what they just saved.
We keep the static build and add a **Live View**: for a logged-in Admin, the browser reads the
current data from Supabase and renders it over the built Recipe page and All recipes, using the
same view components as the build. A Recipe too new to have a page is resolved the same way from
the not-found page.

## Considered options

- **Rebuild on save**: trigger a deploy from each save. An Admin would still wait for a build
  before seeing the change, and the browser would need a way to start one.
- **On-request rendering**: always current, but GitHub Pages serves only static files, so it
  means changing host and running a server that every Visitor depends on.

## Consequences

- Visitors see changes only after the next build, including unpublishing, archiving and deleting.
- Hero Photo files are not held back for the build. Replacing or removing a photo, or deleting its
  Recipe, deletes the old files at once, so pages already built show the letter tile until the next
  build. This is accepted.
- Home, Category and Tag pages, and search, have no Live View, so they lag for Admins too. A new Tag
  has no page until the build.
- A new Recipe's address answers with HTTP 404 until the build, even while an Admin sees it.
