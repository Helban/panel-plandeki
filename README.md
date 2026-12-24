# panel-plandeki

A demo order panel for an invented Polish company, Plandeki Wichura, that sews tarpaulins to size and
installs them. Built so far: enquiries turned into items, corrected by a person, priced by code and
sent as a quote the customer accepts by link, then followed as an order through its stages, with a day
and a history. The readings are typed in by hand for now; the model that will read them comes later. Every visitor gets a private copy that disappears seven days after the last change.

## Run

Needs an official Node.js build, 24.11 or later. The `nodejs` package of Ubuntu is compiled without
TypeScript support and cannot load `cloudflare.config.ts`.

    npm ci
    npm run dev           # local Worker with static files, http://localhost:5173
    npm test              # logic, plain node
    npm run test:worker   # builds, then runs the real Worker locally
    npm run test:browser  # builds, then clicks through it in Chromium (npx playwright install chromium-headless-shell)
    npm run test:all      # one build, then the three sets side by side
    BROWSER=firefox npm run test:browser   # the same in Firefox (npx playwright install firefox)
    npm run lint
    npm run deploy        # needs `npx cf auth login` once

`npx cf deploy --mode check` deploys a separate Worker, `panel-plandeki-check`, whose copies live
30 seconds. A new version goes there first.

## Map

- `src/worker.js` entrypoint. `src/api/` HTTP: routes, session cookie, answers.
- `src/copy/` the Durable Object with one visitor's data, and its tables.
- `src/domain/` logic without platform objects: units, prices, what needs a second look, sample data,
  what the page shows.
- `public/` files the browser gets exactly as they are here. `index.html` + `js/app.js` is the panel,
  `oferta.html` + `js/customer-app.js` the page behind a customer's link. `public/js/texts/` one file per language.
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
- A quote is a copy of the priced lines. While it lives, the enquiry behind it is locked. Taking the
  quote back or the customer's "no" opens the enquiry again; the old quote stays as it was.
- The customer's link opens one quote and nothing else. Its secret stands after the `#`, which browsers
  do not send, so it stays out of logs and link previews. A withdrawn quote loses its secret.
- A draft taken back is deleted, a quote already sent stays on record as withdrawn.
- After the answer the link still shows the quote, without buttons, so the customer can come back to it.
- The first answer of the customer counts, and one quote makes at most one order.
- An order takes its lines from the accepted quote and has the quote's number. Any stage can follow any
  other: things go back for repair, and a wrong click has to be undone.
- Every change goes into `events` in the same transaction. A change that changes nothing is not an event
  and does not prolong the life of the copy.
- An order without installation is "collected", never "installed".
- `/?start=zapytanie` opens the unread enquiry, `/?start=zlecenia` the orders. The parameter leaves the
  address with the first screen, so a refresh stays where the person is.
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
- On paper the letterhead and the note about the invented company repeat on every page only because the
  sheet is a table there and both groups refuse to break (`css/customer.css`).
- `public/_headers` covers static files only. The Worker sets its own headers in `src/api/responses.js`.
- Safari keeps no `Secure` cookie on plain http, localhost included: the page tests cannot run in WebKit, a
  deployed address can. It also refuses a date field that a person has emptied, hence the button that removes the day.
- For a minute or so after a deploy the old and the new version answer in turns, and a new Worker can
  reach a Durable Object still running the old class. New routes then give 404 or 503, and files
  come in the old version. `scripts/check-live.js` waits until every file is the new one three times in a row.
