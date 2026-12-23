# panel-plandeki

A demo order panel for an invented Polish company, Plandeki Wichura, that sews tarpaulins to size and
installs them. Built so far: enquiries turned into items, corrected by a person and priced by
code. The readings are typed in by hand for now; the model that will read them comes later. Every visitor gets a private copy that disappears seven days after the last change.

## Run

Needs an official Node.js build, 24.11 or later. The `nodejs` package of Ubuntu is compiled without
TypeScript support and cannot load `cloudflare.config.ts`.

    npm ci
    npm run dev           # local Worker with static files, http://localhost:5173
    npm test              # logic, plain node
    npm run test:worker   # builds, then runs the real Worker locally
    npm run test:browser  # builds, then clicks through it in Chromium (npx playwright install chromium-headless-shell)
    npm run lint
    npm run deploy        # needs `npx cf auth login` once

`npx cf deploy --mode check` deploys a separate Worker, `panel-plandeki-check`, whose copies live
30 seconds. A new version goes there first.

## Map

- `src/worker.js` entrypoint. `src/api/` HTTP: routes, session cookie, answers.
- `src/copy/` the Durable Object with one visitor's data, and its tables.
- `src/domain/` logic without platform objects: units, prices, what needs a second look, sample data,
  what the page shows.
- `public/` files the browser gets exactly as they are here. `public/js/texts/` one file per language.
- `test/unit/` logic, `test/worker/` the built Worker over HTTP, `test/browser/` the page in Chromium.
- `cloudflare.config.ts` name, bindings, Durable Object class, lifetime of a copy.

## Business rules

- Looking around writes nothing. The first change creates the visitor's copy.
- A change never lands in a different copy than the one the tab is showing. If that copy is gone, the
  page says so and offers a new one.
- A copy is opened by its id together with a secret kept in an HttpOnly cookie. The id alone opens
  nothing.
- Amounts are whole grosze and sizes whole millimetres. A line is rounded to a grosz, half up; VAT is
  counted once, on the sum of the lines.
- An enquiry with one unknown size, quantity or price has no total at all. A partial sum would look like
  the price.
- A reading may only name codes from the catalogue. Any other code counts as no match.
- All data is invented and visibly so: example.com addresses, zero phone numbers, tax ids with a wrong
  check digit, a town that does not exist.

## Traps

- Changing the tables or the sample data requires a higher `COPY_VERSION` in `src/copy/schema.js`.
  Older copies then count as expired; there are no migrations.
- Only `create()` may write to an object without tables. Any other method that wrote first would bring
  an empty object to life for every stale cookie.
- The session cookie is `Secure`, so the panel cannot work over plain http. The Worker redirects, and for that
  the start page runs through it (`runWorkerFirst`).
- `public/_headers` covers static files only. The Worker sets its own headers in `src/api/responses.js`.
- For about half a minute after a deploy the old and the new version answer in turns, and a new Worker can
  reach a Durable Object still running the old class. New routes then give 404 or 503. Wait a minute
  before `scripts/check-live.js`.
