# Lexora front end

Angular 22 application of Lexora, built from the clickable mockup (blue style by default, the colours and logo of
each installation coming from its settings; sidebar that can be hidden, drawer menu on tablets and phones). It talks
to the REST API of `lexora-infrastructure` only through a client generated from the OpenAPI contract.

Built so far:

| Screen | Route | Content |
|---|---|---|
| Connexion | `/connexion` | Token login (`POST /api/auth/login`); the password is not kept |
| À traiter | `/a-traiter` | Widgets, each shown only with its grant: overdue invoices and requests to recall (`invoicing:debtors_open`), folders to invoice (same grant), figures of the month with the VAT to put aside (`booking:overview`), folder search (`invoicing:folder_search`) |
| Dossiers | `/dossiers` | Register of the folders: by name (any word) or number, by client (API search), type, status and person in charge, sorted by name, number or opening, 50 per page; opening a folder with its first client (status « En cours » and the user's initials by default) |
| Dossier | `/dossiers/:id` | Folder details changed (« Modifier ») or the folder deleted with everything it holds (its name typed to confirm); clients added, changed, their mandate ended, or removed when entered by mistake (a client with invoices, requests or payments is kept); header and summary (to invoice, available advances, not covered, owed by the clients); timeline by month with filters (sessions, invoices & requests, cash); quick entry of a session; side panel to issue an invoice (shares between two clients with a slider, 5 centimes), request an advance, record a payment received outside the bank file (oldest documents first, surplus as a spontaneous advance), and the detail of each event with its actions: correction (« Modifier ») of a session not yet invoiced, of an invoice — date, delay, discount, VAT, split, with the new totals — or of a request — date, amount, split —, settlement at a date (« Solder ») and reopening, deletion of an invoice (its sessions open again) or a request; PDF with the chosen letter template, reminder, deletion of an open session, cancellation of an advance or a payment; clients with what each still owes ; payment slips of the folder (collapsible « Bulletins de versement »): QR references grouped by five, the document each was issued for, correction of a number, deletion of an unused slip, registration of a typed or scanned reference; under each slip, the payments and advances received with it, each opening its entry in the timeline |
| Débiteurs & rappels | `/debiteurs?document=F-12` | Overdue invoices and requests, the longest overdue first; the reminder letter with the template of its number (1st, 2nd…), its text editable for this reminder only with fields inserted at the cursor, one letter per client or a single one, attachments; a preview filled like the PDF (same placeholders, one copy per client with its QR-bill amount); "create and print" records the reminder for what is still due and opens its PDF, then proposes the next unpaid document |
| Documents payés | `/debiteurs/payes` | With `invoicing:debtors_payed`, linked from Débiteurs: invoices and advance requests paid or settled, year by year, most recently paid first; all, invoices only or requests only; search by reference (`F-12`, `P-7`) or folder; amount, received and written-off totals; settled documents show what was given up; each reference opens the document in its folder |
| Dépenses | `/depenses`, `/depenses?onglet=ordres` | Office payments month by month (previous / next month), filters Normal / Frais / Ordres / À payer (unpaid ones of every month); tiles: spending of the month, VAT included (not deductible at the net tax rate), left to pay, monthly standing orders; editor of one-off payments (VAT included computed as the API does, paid today / not yet paid); payments booked by a standing order are read-only and lead to their order; standing orders created, changed, suspended or deleted; the next month's orders booked in one click after a confirmation, for the month the API proposes |
| Comptes de tutelle | `/dossiers/:id/comptes` | The books of a tutelage folder (button « Comptes de la tutelle » on the folder): the Dépenses screen on the folder's own payments and standing orders, booked for the folder only; no office VAT tile |
| Décompte TVA | `/tva` | Net tax rate method: first / second semester, year or free period, year by year; money received (invoice payments and advances) × rate = VAT due, with the filing deadline (two months after the period) and a status (running, to pay, late, paid); the rate can be changed (booking settings) while the period is unpaid; recording a payment freezes the money received and the rate, warns when the books changed since, and refuses periods overlapping a paid one; month by month with the amount to put aside; VAT paid history; incomes of the period; period statement PDF; figures copied for the AFC form |
| Synthèses | `/syntheses`, `?onglet=personnes`, `?onglet=releves` | Monthly overview of a year (advances, invoice payments, incomes, paid expenses, balance, bars), totals, average over the months elapsed, comparison with the same months of the year before, VAT due at the net tax rate; per person (folders handled, honoraries, money received and share, for the year, last year or the last 12 months: everyone with `admin:users`, otherwise one's own figures); period statements with their figures and the PDF |
| Modèles de lettres | `/modeles` | Templates grouped by document type; name, printed title, use, intended recipients, pages of each copy (letter, itemised statement for invoices; the legacy layout names are kept); fields inserted at the cursor, unknown fields and missing amounts flagged; formatted text (TipTap: bold, italic, underline, lists, alignment) or plain text — plain-text templates stay plain until converted, as the legacy application would print HTML tags; preview filled with sample data, copy by copy, filled fields highlighted; duplicate, delete; unsaved changes are not lost by picking another template |
| Encaissements | `/encaissements` | Import of the camt.054 notification of the bank (drop or choose the file): each credit matched by its reference, suggested by amount and name, or associated by hand with an open document; overpayments and suggestions to confirm; transactions already imported shown and never booked twice; foreign currencies left aside. `python3 ../tools/sample-camt054.py` writes a sample file paying the open documents of the demo data |
| Paramètres | `/parametres` | Invoicing defaults (hourly rates, payment delays, VAT number, VAT invoiced), the net tax rate with a link to the VAT page where it is changed, folder statuses and session wordings added or removed; each part read-only without its grant |
| Mot de passe | `/mot-de-passe` | From the user's name in the header: every user changes their own password (12 characters or more), giving the current one; their other sessions end |
| Utilisateurs | `/utilisateurs?u=name` | With `admin:users` only (also hidden from the menu and the search): accounts created, profile and password changed, deleted; rights in groups, each box saved when ticked, grant all / remove all. An administrator cannot delete their own account nor remove their own `admin:users` (the API refuses it too, `OWN_ACCESS`); changing one's own rights updates the menu at once |

The header holds a search field for every screen (`shell/global-search.ts`, rules in `global-search.model.ts`): folders
by number, name or a client's name, invoices and advance requests by reference (`F-12`, `P-3`), payment slips by
their QR or creditor reference, and the screens by name. `/` or Ctrl+K (⌘K) focuses it, the arrows choose, Enter opens,
Escape clears; on phones it opens from an icon. A document opens its folder with the document selected
(`/dossiers/2?element=f12`). Each kind of result is searched only with its grant (`invoicing:folder_search`,
`invoice_display`, `request_display`, `debtor_search`).

## Run

Node 22.22+ or 24.15+ (`nvm use` picks the version of `.nvmrc`; the `node` 20 on the PATH is too old). The API must run on port 8080, e.g. on H2 from the repository root:
`java -jar lexora-infrastructure/target/lexora.jar --spring.profiles.active=h2`.

```bash
npm install
npm start          # http://localhost:4200, log in as demo / demo
npm test           # unit tests (Vitest)
npm run build      # production build in dist/lexora-frontend
npm run e2e        # end-to-end scenarios (Cucumber + Serenity/JS + Playwright) on the built jar, see below
```

`ng serve` forwards `/api` to `http://localhost:8080` (`proxy.conf.json`), so the browser sees one origin. When the
front end is served from another origin, add it to `lexora.security.allowed-origins` of the API.

In production the front end is not served apart: `mvn verify` at the root builds this folder as the Maven module
`lexora-frontend` (its own Node in `target/`, `npm ci`, `npm run build`, `npm test`) and the API's jar serves it,
with `index.html` for every screen path such as `/dossiers/2` (`FrontendConfiguration`).

## End-to-end tests

Executable specifications in Gherkin (`e2e/features/*.feature`), run by Cucumber.js and written with the Screenplay
pattern of [Serenity/JS](https://serenity-js.org) driving Chrome through Playwright. They cover logging in and out,
a folder from opening to the paid invoice (with its PDF), corrections, payment slips and paid requests, every screen of
the menu, the header search and the language toggle. Any error in the browser console fails a scenario.

```bash
mvn package -DskipTests    # at the root: the jar under test (stop an application running from it first)
cd lexora-frontend
npm run e2e                # starts the jar on port 8081 with a fresh in-memory H2 database and the demo data
npm run e2e -- e2e/features/login.feature           # one feature
npm run e2e -- --name "wrong password"              # scenarios by name
npm run e2e:check          # type checks the steps and the Screenplay layer
```

Layout, from the most business-like to the most technical:

| Folder | Holds |
|---|---|
| `e2e/features` | The scenarios, in English, with « Dana », the office assistant, logged in as `demo` |
| `e2e/steps` | Cucumber step definitions: each step hands Dana tasks and checks answers to questions |
| `e2e/screenplay/tasks` | What Dana does, in the office's words: `OpenANewFolder`, `RecordASession`, `IssueTheInvoice`, `RecordACashPayment`…; `api.ts` prepares data through the API |
| `e2e/screenplay/questions` | What Dana checks beyond the page text: amounts, the stored session, the current path |
| `e2e/screenplay/ui` | Where things are on each screen (`PageElement`s by role, label or id) |
| `e2e/support` | The application and Chrome for the run, a fresh browser context per scenario, the actors and Serenity/JS |

To add a scenario, write it in a feature, run `npm run e2e`: Cucumber prints the missing steps. Implement them with
existing tasks, or add a task to `screenplay/tasks` built from `ui` elements.

Reports: the console during the run, then two HTML reports in `target/`:

- `site/serenity/index.html`, the Serenity BDD report (living documentation): results by feature, each scenario with
  Dana's tasks and interactions, durations, and screenshots of failures (of every step with `E2E_PHOTOS=all`).
  `npm run e2e` writes it after the run, passed or failed, with the Serenity BDD command line (a Java jar downloaded
  once from Maven Central into `node_modules/@serenity-js/serenity-bdd/cache`). `npm run e2e:report` rewrites it
  from the results of the last run.
- `cucumber/frontend.html`, Cucumber's own one-page report. The tests use the Chrome installed on the machine (`E2E_CHANNEL=chromium` after
`npx playwright install chromium` for Playwright's own; `E2E_HEADED=1` to watch). `E2E_JAR` tests another jar,
`E2E_PORT` changes the port, and `E2E_BASE_URL` tests an application already running. The scenarios create and change
data, so never point them at a database that matters. They are not part of `mvn verify`: they need a browser.

## API client

`npm run generate:api` (run automatically before `start`, `build` and `test`) generates the Angular services and models
from `../lexora-infrastructure/src/main/resources/static/openapi/lexora_openapi_v1.yaml` into
`src/app/api/generated` with openapi-generator 7.26 (`typescript-angular`, settings in `openapitools.json`). The folder
is not versioned: change the contract, regenerate, and the compiler points at what to adapt. Java is needed to run the
generator.

## Authentication

- The login page sends the user name and password once to `POST /api/auth/login` and receives a token; only the token
  and its times are kept, in `sessionStorage` (`lexora.session`, lost when the tab is closed). `authInterceptor` adds
  `Authorization: Bearer …` to every `/api` call.
- After a successful call, a token older than five minutes is renewed in the background (one renewal at a time): the
  session lasts while the user works, ends after an hour without activity and at the latest eight hours after the
  login. A timer at the token's end returns to the login page at once, with "Votre session a pris fin".
- A 401 during a session (expired, ended, password changed, user removed) ends it and returns to the login page,
  which brings the user back to where they were. Logging out ends the session on the server too.
- Calls carry `X-Requested-With: XMLHttpRequest`, so the browser never shows its own login popup.
- Amounts are computed in centimes with the rounding of the API (`shared/money.ts`): VAT truncated to 10 centimes,
  shares rounded to 5 centimes. Invoices and requests are always issued with shares: what each client owes, the payment
  form and the QR-bills work per client.
- Grants come with the user (`module:page`); `AuthService.hasGrant` decides which widgets to show. The API still checks
  every call.

## Error messages

The API returns a `code` and `params` with each error; `shared/errors.ts` holds the French and English text of every
code (`Record<Problem.CodeEnum, …>`: a code added to the contract does not compile until translated), and
`problemMessage(error, fallback)` gives the text to show. The English `detail` of the API is never shown.

## Languages

The interface is in French or English, switched by the FR | EN button (header, menu drawer and login page); the choice
is kept in the browser (`localStorage`, key `lexora.lang`). French is the default.

- `i18n/i18n.ts`: the `lang` signal and `texts`, the texts of the current language. Components expose
  `protected readonly tx = texts` and templates read `tx().section.key`; texts with values are functions
  (`tx().folder.page.openSessions(n)`). Rules that build texts (timeline, bank matching…) read `texts()` inside
  `computed`, so everything follows a switch without reload.
- Each feature has its `*.i18n.ts` with `xxxFr` and `xxxEn: typeof xxxFr`: a text missing in English does not compile.
  `messages.fr.ts` / `messages.en.ts` gather them; `common.i18n.ts` holds the shared words and the month names.
- Page titles come from the route's `data.titleKey` (`TranslatedTitleStrategy`); error codes have a French and an
  English table in `shared/errors.ts`.
- What is printed stays French: letters, the letter preview and the placeholders' sample values, like the PDFs the
  API produces. Data (folder names, wordings, statuses) is shown as entered.

## Branding

`core/brand.ts` (`BrandStore`) loads the brand of the installation from `GET /api/branding` before the first page
(`provideAppInitializer` in `app.config.ts`; the Lexora defaults when the API cannot be reached). It sets `--accent` and
`--accent-dark` on the page, and `styles.css` derives `--tint`, `--accent-border` and `--accent-shadow` from them: use
these tokens rather than blue literals. `core/brand-mark.ts` (`<lx-brand>`) shows the logo, name and tagline (header,
login page; class `stacked` puts the tagline under the name). The favicon comes from the API too (`index.html`). The
settings themselves are described in the repository's README.

## Layout

```
src/app/
  api/generated/   client generated from the contract (not versioned)
  core/            AuthService, authInterceptor, authGuard, BrandStore and <lx-brand>
  shell/           header, sidebar / drawer, navigation entries
  i18n/            language switch, texts of both languages, page titles
  shared/          formatting of amounts (1'230.40) and dates (24.10.2026)
  features/        one folder per screen: login, home (widgets and their rules in home.model.ts), folders, folder, …
                   folder/: FolderStore (data, reloaded after each change), timeline.model.ts, shares.ts and
                   payment.model.ts (the rules, unit-tested), one component per panel
```

Styles: design tokens and shared classes (buttons, cards, widget rows) in `src/styles.css`, the rest in each component.
Below 900 px the sidebar becomes a drawer; below 640 px the header keeps only icons.
