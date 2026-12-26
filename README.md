# panel-plandeki

https://panel.helban.dev in Polish, https://panel.helban.dev/en/ in English.

A demo order panel for an invented company that sews tarpaulins to size and installs them: Plandeki Wichura in Polish, Gustwick
Covers in English, each with its own prices, customers and messages. An enquiry, an e-mail or a PDF with it, becomes a list of items. A person corrects it, code counts the price, and
the customer accepts the quote behind a link or downloads it as a PDF. The quote then becomes an order with a day, stages and a history.

Three roles share the panel: the office, the owner who approves big quotes, and the crew, whose view for a phone
has no prices. Every customer has a card, the owner has a page with the numbers of the day, and the orders can be
saved as a file for Excel. Claude read the sample messages beforehand and reads a changed or pasted one, or an uploaded PDF, live. There
are no user accounts, no connected mailbox and no e-mails sent: the page says so.

Every visitor gets a private copy that disappears seven days after the last change.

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

The deployed Worker needs three secrets, `ANTHROPIC_API_KEY`, `TURNSTILE_SECRET` and `CHECK_KEY` (`npx cf workers secrets update`).
Tests replace both services with stand-ins from `test/worker/stand-ins.js`, and make the PDF files in a local Chrome that the
test server brings by itself (it refuses to run as root). They read the files with `pdftotext`, from `poppler-utils`. The local server has no secrets, so there a
live reading ends with the empty form.

The two scripts that call the Claude API take the key from `ANTHROPIC_API_KEY`:

    node scripts/read-samples.js                        # reads the sample messages again, after a change of one or of the instructions
    node scripts/compare-models.js en results.json 3    # each model, three rounds over eval/en/enquiries.js, graded against the key
    node scripts/compare-models.js en results.json 3 documents    # the same over the PDF files of eval/en/documents.js

`node scripts/make-documents.js <language>` prints the invented PDF files again, the one behind the sample enquiry (`documents/`) and the
ones for measuring. A new sample file needs a new stored reading.

`scripts/check-live.js <address>` goes over a deployed version right after a deploy. `CHECK_KEY=... node scripts/weekly-check.js`
is for a weekly timer: it walks the public panel to a quote in both languages in a browser, downloads one PDF file, and has two things read
live, a message in English and a PDF in Polish, about three cents.
It ends with an error at the first thing that does not work, so the timer can raise an alarm.

`npx cf deploy --mode check` deploys a separate Worker, `panel-plandeki-check`, whose copies live
30 seconds. A new version goes there first.

## Map

- `src/worker.js` entrypoint. `src/api/` HTTP: routes, session cookie, answers.
- `src/copy/` the Durable Object with one visitor's data, and its tables.
- `src/reader/` what the model is told, the shape of its answer, the call, and the Durable Object that makes it. The Worker and
  the scripts share it.
- `src/quote-file/` the PDF file of a quote: the call to Browser Run, and the script that draws the quote in that browser.
- `src/limits/` the Durable Object that counts what an address, a copy and everybody together have used up today.
- `src/domain/` logic without platform objects: units, prices, what needs a second look, sample data,
  what the page shows. It gets the edition as an argument and knows no language of its own.
- `src/editions/` one folder per language with the same files: price list, tax, time zone, holidays, the customers and messages of the
  samples, what the model is told and what it answered.
- `public/` files the browser gets exactly as they are here. `index.html` + `js/app.js` is the panel,
  `oferta.html` + `js/customer-app.js` the page behind a customer's link, `en/index.html` and `en/quote.html` the same in English.
  `public/js/texts/` one file per language, `js/texts.js` picks the one of the page.
- `eval/` invented enquiries and PDF files with the right answers, a folder per language, and the grader that puts readings through the
  panel's own code.
- `documents/` the source of the sample document. The PDF files and the pictures of their pages are in
  `public/dokumenty/` and `public/documents/`.
- `test/unit/` logic, `test/worker/` the built Worker over HTTP, `test/browser/` the page in Chromium.
- `vite/` the plugin that packs the customer's page into one piece for the PDF file.
- `cloudflare.config.ts` name, bindings, Durable Object class, lifetime of a copy.

## Business rules

- Looking around writes nothing. The first change creates the visitor's copy.
- A change never lands in a different copy than the one the tab is showing. If that copy is gone, the
  page says so and offers a new one.
- A copy is opened by its id together with a secret kept in an HttpOnly cookie. The id alone opens
  nothing.
- A copy belongs to one language and keeps it. Each language has a cookie of its own, so the switch at the top opens another copy and
  leaves the first one as it was. The page names its language in the header `X-Panel-Language`.
- A quote is shown, printed and saved in the language of its copy. A link put behind the address of the other page leads to the right one.
- Amounts are whole grosze or pence and sizes whole millimetres. A line is rounded to one of them, half up; VAT is
  counted once, on the sum of the lines.
- An enquiry with one unknown size, quantity or price has no total at all. A partial sum would look like
  the price.
- A quote is a copy of the priced lines. While it lives, the enquiry behind it is locked. Taking the
  quote back or the customer's "no" opens the enquiry again; the old quote stays as it was.
- Five steps lead a visitor from the message to the owner's day. The Worker reads from the events how far they have come
  (`src/domain/guide.js`), with whatever enquiry they have taken; only the last step, a look at "Dziś", is remembered by
  the browser. Whoever closes the steps can bring them back.
- The switch of the roles waits for the fourth step. It is there at once after `?start=zlecenia` or `?start=orders`, or when the steps
  are closed, and with the first change of the role; once seen it stays.
- A step says what to press only where it can be pressed. It speaks about the enquiry on the screen, or else the last
  one worked on that can get a price: nobody is led on with a message about screws.
- The role is kept in the copy and changed with a switch that stands in for signing in: there are no accounts here.
  `src/domain/roles.js` lists who may do what, and the copy checks it before every change.
- The crew's answer is put together field by field without prices, quotes and enquiries (`src/domain/crew-view.js`).
- A quote above 5 000 zł net, or £2,500, waits for the owner before it can be sent. One she prepares herself needs nobody else.
  Sent back by her, it is deleted and the enquiry opens for corrections.
- The office starts with a quiet bell, because looking around writes nothing and could not make it quiet.
- The bell shows what other roles and customers did, and counts what came since that role last looked at it.
- Every change says which role the tab was showing. A tab left behind by a switch in another one is refused and shown
  the real role, or it would act with rights its screen does not show.
- The number of a quote is never used twice, not even after a draft was deleted.
- New enquiries go in as the office: the page changes the role when the owner sends one.
- Only the owner gets "Dziś". The Worker sends what belongs to each list and never a count or a sum beside it, so a
  number and its list cannot differ. An enquiry is without an answer until a quote is with the customer. "This week" runs
  to Sunday, by the calendar of the workshop, in Poland or in England, and leaves out what is done and what is late, so no order stands in two rows.
- The CSV file is made on the page, from orders the Worker has sent to that role anyway.
- The customer's link opens one quote and nothing else. Its secret stands after the `#`, which browsers
  do not send, so it stays out of logs and link previews. A withdrawn quote loses its secret.
- The PDF file of a quote opens with the same link and nothing else, also from the panel, where the button is there only once
  the quote has been sent. The file holds what the customer's page shows.
- The page, its print and the file are one template. While building, `vite/quote-template.js` packs `oferta.html` and `en/quote.html`, each with its style
  sheets, the fonts in Base64 and the modules that draw a quote, into one page per language, and the Worker adds the quote as data.
  That page may load nothing and run only its own script (its Content-Security-Policy). `npm run dev` packs it once: start it
  again after a change of the page.
- Browser Run, which prints the file, gives the free plan ten minutes a day and one file every ten seconds, for the whole
  account. So one copy gets 5 files a day, one address 10 and everybody together 50, counted before the browser starts and
  not given back after a failure. Whoever comes within ten seconds of somebody else waits for a turn, once.
- Measured on 26 December 2026: a file takes the browser 0.13 to 0.26 s, also with 40 items on eight pages, the most a quote
  may have, and the customer has it in less than a second, or in about 10 s after waiting for a turn. A page that is never ready may take 3 s
  (`filePrint`), yet the refusal came after 6.5 and 7.6 s. Fifty of those would take 380 s, so other projects of the account keep the rest.
- Without a file, for whatever reason, the page says why and points at the print button. The page keeps a file it has: a
  second press costs nothing. The answer of the customer is written on the file, so after it there is a new one.
- A quote carries the day it was sent where the workshop is, whatever the clock of the browser says.
- A draft taken back is deleted, a quote already sent stays on record as withdrawn.
- After the answer the link still shows the quote, without buttons, so the customer can come back to it.
- The first answer of the customer counts, and one quote makes at most one order.
- An order takes its lines from the accepted quote and has the quote's number. Any stage can follow any
  other: things go back for repair, and a wrong click has to be undone.
- Every change goes into `events` in the same transaction. A change that changes nothing is not an event
  and does not prolong the life of the copy.
- An order is late from the first midnight after its day where the workshop is, whatever the clock of the browser says.
- An order without installation is "collected", never "installed".
- `/?start=zapytanie` and `/en/?start=enquiry` open the unread enquiry, `/?start=zlecenia` and `/en/?start=orders` the orders. The parameter leaves the
  address with the first screen, so a refresh stays where the person is.
- The model only reads. It never counts, sets a price or fills in what the message leaves out: an empty field says
  whether the client left it out, wrote it without a unit, or wrote something that cannot be used.
- Before a live reading is paid for: the size of what was sent (6000 characters, 2 MB for a file), Turnstile, a limit on bursts from
  one address, for a PDF its first bytes and the free count of its tokens, then a place among the 5 readings of the copy, the 20 of the address and
  the 50 of everybody that day (UTC). An outage or a used up limit ends with the message next to an empty form, and the rest of
  the panel works without the model. Only a PDF stopped by the first three stays on the page where it was chosen: nobody has
  taken it over yet.
- A file that is no PDF, is over 2 MB, has a password, is damaged or counts more than 20 000 tokens (about five full pages) is
  turned away with the reason. Nothing is saved then, and what was typed stays in the form.
- An uploaded PDF is never stored. The Durable Object that reads it has it in memory until the answer comes, or, when the file
  does not get as far as a reading, until the platform drops the idle object. The browser tab has it as long as it stays open. A file may take a minute to arrive, and nobody who has not passed Turnstile can begin to send one: an
  object that waits uses up a daily allowance of the free plan too. After a refresh the page says so and takes the file again, for comparing only.
- The code can look for the words of an item in the message, but not in a document. So everything that comes from a document has a
  "compare with the document" button instead of a check.
- When the message and the document give two values for one field, the model reports both, the code empties the field whatever the
  model has put there, and a person picks. Both values stay beside the field after that. Two values inside a document that came
  alone are reported as a conflict, in words, and there it is the model that leaves the field empty. The same size in other units is no
  difference. In English a size may come in feet and inches: the model copies the numbers, `8 ft 6 in` as 8 and 6, and the code turns them
  into millimetres. A message that says the document is out of date corrects it. When the two name different goods, the model is told to
  match the item to nothing in the catalogue, so a person has to.
- After a refresh the page takes any PDF for comparing. The name of the first one was not kept, so it says that it cannot check.
- A sheet of the sample document is never drawn narrower than 40rem: on a phone it slides sideways, and its letters stay above
  12 px. Beside the items on a wide screen it is only as wide as its column, with letters of about 10 px, and opens in full with a press.
- The weekly check is a program, and Turnstile is there to stop programs. The header `X-Check-Key` with the right key takes the
  place of that one check; every limit still holds. Without `CHECK_KEY` on the server nobody passes this way.
- Search engines may list the two start pages of the public address only. A quote, the API, the scripts and the pages of every other address say `noindex`.
- Every stage of an order keeps its place among the buttons, the present one too: a second press in the same spot must not
  take the order back.
- The daily numbers live outside the visitors' copies, so starting again does not reset them. Addresses are kept only
  as an HMAC under a key that is thrown away at midnight. An IPv6 address counts by its /64 network.
- A copy takes 1000 written rows, the 110 or so of making it included: about 220 ordinary changes, or about ten quotes of 40 lines
  prepared and deleted. It also takes 30 enquiries of the visitor's own and 40 lines in each. One address makes 50 copies a day,
  everybody together 500. Rows are what the platform's free plan limits (100 000 a day, and then every object on the account
  stops): one address can use up about half of them. Our count is the stricter one: for a copy filled with small changes
  the platform counted 780 rows where we had 1001, and none for deleting it (25 December 2026). Three addresses
  working together still use up all, and one connection with a whole /56 of IPv6 counts as many addresses. The other daily allowances of that plan have no guard here: 100 000 requests, and 5 million
  rows read, of which one look at a copy filled to the brim takes about 570.
- A sample nobody has changed is answered from its stored reading, for free.
- A thing we do not sell stays on the list without a price until a person matches it to the catalogue or removes it.
- When one source gives two values for the same thing, the field stays empty, both stand beside it, and a person decides.
- "Not stated" is not "no": an item whose message does not mention installation has no price until a person decides.
- A reading may only name codes from the catalogue. Any other code counts as no match.
- All data is invented and visibly so: example.com addresses, phone numbers of zeros or from the British range kept for films, tax ids with
  a wrong check digit, towns that do not exist.

## Which model reads

`claude-sonnet-5-6`, measured on 24 December 2026 on 33 invented enquiries, three times each:

| | Haiku 5.5 | Sonnet 5.6 |
|---|---|---|
| wrong values without a warning, of 1146 | 0 | 0 |
| two different values in the message, not reported, of 18 | 6 | 0 |
| time of one reading, median / longest | 4.2 s / 10.6 s | 2.5 s / 6.3 s |
| cost of one reading | 0.0007 USD | 0.0091 USD |

The difference is in messages that say "8 pieces" at the top and "6 pieces" at the end. In two of the six such messages
Haiku picked one value every time and did not say so. Fifteen items fit in the limit of 4000 output tokens, thirty do not.

### With a PDF

Measured on 25 December 2026 on 28 invented enquiries with a PDF (`eval/pl/documents.js`: tables, letters, a form, a drawing, three
files of grey, tilted pictures of pages without a text layer), three times each:

| | Haiku 5.5 | Sonnet 5.6 |
|---|---|---|
| wrong values without a warning, of 1191 | 1 | 0 |
| two different values, not reported, of 48 | 1 | 0 |
| time of one reading, median / longest | 5.3 s / 11.3 s | 3.1 s / 10.6 s |
| cost of one reading | 0.0011 USD | 0.0156 USD |

Four of the 28 were never used to improve the instructions: on them both models have 0 of 360 and 0 of 9. These are small files. The
dearest reading the limits let through, 20 000 tokens in and 4000 out, costs 0.08 USD on Sonnet, so 50 of them a day use up a budget
of 20 USD a month in five days. The budget of the key is the last stop, and after it everybody gets the empty form.

An early sample message, "4 for the sides, the rest as in the document", was read as a correction, and nobody was told about the 6
in the file. The instructions now say what a correction is, and that message is one of the 28.

### In English

Measured on 26 December 2026 on invented enquiries in British and American English, three times each. Most of them are the Polish ones above
told in English. Eleven messages and four documents use feet, inches or yards, and on those Sonnet has no mistake either: 0 of 423 values. A size in yards
stays empty and marked. The
instructions did not change after a first trial round. Two messages did: "it is about 15 covers" can also mean "roughly 15", so now they say
"we need 15".

| | Haiku 5.5 | Sonnet 5.6 |
|---|---|---|
| 38 messages: wrong values without a warning, of 1248 | 3 | 0 |
| two different values in the message, not reported, of 21 | 4 | 0 |
| 27 messages with a PDF: wrong values without a warning, of 1167 | 9 | 0 |
| two different values, not reported, of 45 | 0 | 0 |
| time of one reading, median / longest: message | 3.4 s / 7.5 s | 2.3 s / 6.2 s |
| the same with a PDF | 5.4 s / 11.6 s | 3.0 s / 11.5 s |
| cost of one reading, message / with a PDF | 0.0007 / 0.0012 USD | 0.0094 / 0.0163 USD |

## CPU time

The free plan of the platform gives the Worker 10 ms of CPU time for a request and only now and then lets more through. Reading in
the Worker took 21 to 80 ms for a file of 2 MB, and 13 to 39 ms for a text, most of it the library for the Claude API. That work is
therefore done in a Durable Object of its own (`src/reader/enquiry-reader.js`), which has 30 s. The Worker only passes the stream on:
1 to 8 ms over 15 uploads on the check address, and in the released version 3 ms for each of three files of 2 MB and for a text
(25 December 2026). The object took up to 38 ms for one step. A request for the PDF file of a quote takes the Worker 1 to 3 ms.

## Traps

- The English CSV file has commas and decimal points, for a Windows set to English. On a Polish one Excel puts every row into a single cell
  (seen in Excel 16). Nobody has opened the file on an English Windows yet.
- The Polish CSV file is for a double click in a Polish Excel: semicolons, decimal commas, the UTF-8 mark, and days written as
  "18 gru 2026", because a day in digits does not fit a new column and shows as ########. 10 to 31 March are still
  a pixel too wide (all twelve months measured in Excel 16). Text that would become a formula or a number gets
  an apostrophe in front, which Excel shows. Measured with Aptos Narrow 11, the font Excel starts with now.
- `panel-plandeki-check` lets everybody through Turnstile, because it uses the public test key, and it lives on the same daily
  allowances of the account. So its `ANTHROPIC_API_KEY` is a real key only for the time of a check, `off` afterwards, and its
  workers.dev address is switched off between checks. A deploy with `--mode check` switches it on again.
- Changing the tables or the sample data requires a higher `COPY_VERSION` in `src/copy/schema.js`.
  Older copies then count as expired; there are no migrations.
- `src/editions/*/readings.js` is generated. A unit test goes red when a sample message, the instructions, the
  catalogue or the model no longer match the stored answers.
- Only `create()` may write to an object without tables. Any other method that wrote first would bring
  an empty object to life for every stale cookie.
- The session cookie is `Secure`, so the panel cannot work over plain http. The Worker redirects, and for that
  the start page runs through it (`runWorkerFirst`).
- On paper the letterhead and the note about the invented company repeat on every page only because the
  sheet is a table there and both groups refuse to break (`css/customer.css`). The white edge is a part of the sheet, because
  "Margins: none" in the print dialog removes the page's own.
- Eyelets given in feet and inches together (`every 1 ft 6 in`) have no field for the inches. In four tries the model turned them into one unit
  twice and left them empty twice, and then the panel says that the spacing was not given. The price does not depend on it.
- In English a comma groups thousands, so `1,500` in a field is refused with an example instead of being read as a metre and a half.
- A module of the page takes its language from `<html lang>` when it loads. A test in plain Node gets Polish, unless it sets `document` first
  (`test/unit/english.test.js`).
- A new text goes into both files in `public/js/texts/`, and a new element into both pages: unit tests compare them.
- `public/_headers` covers static files only. The Worker sets its own headers in `src/api/responses.js`.
- Safari keeps no `Secure` cookie on plain http, localhost included: the page tests cannot run in WebKit, a
  deployed address can. It also refuses a date field that a person has emptied, hence the button that removes the day.
- What a style sheet says about page breaks stops at the edge of a size container, and the lines of a quote are one. The printed
  total stays with the last line because that line keeps room for it (`css/customer.css`).
- For a minute or so after a deploy the old and the new version answer in turns, and a new Worker can
  reach a Durable Object still running the old class. New routes then give 404 or 503, and files
  come in the old version. `scripts/check-live.js` waits until every file is the new one three times in a row.
