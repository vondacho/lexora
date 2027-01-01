# Lexora

Legal Practice Management System.

## Architecture

Hexagonal (ports and adapters), one Maven module per layer so that the compiler enforces the dependency direction:

```
lexora-infrastructure  ──>  lexora-application  ──>  lexora-domain
 Spring Boot, JPA, REST,       use cases                  aggregates, value objects,
 security, configuration       (plain Java +              business rules, repository ports
                               jakarta @Transactional)    (plain Java)
```

| Module | Content |
|---|---|
| `lexora-domain` | Domain model by bounded area: `folder`, `customer`, `honorary`, `invoice`, `advance`, `ticket`, `billing`, `booking`, `template`, `settings`, `user`, `shared`. Repository interfaces (ports) live next to their aggregate. No framework. |
| `lexora-application` | Use cases, one class per area (`InvoiceUseCases`, `DebtorUseCases`, `BookingUseCases`, ...), each public method being one use case. Read models for statements, overviews and reports. |
| `lexora-frontend` | Angular 22 application (npm project, not a Maven module): see [its README](lexora-frontend/README.md). |
| `lexora-infrastructure` | `persistence`: JPA entities on the legacy tables, Spring Data repositories, adapters implementing the domain ports. `web`: REST controllers implementing the API interfaces generated from the contract. `security`: token login (and optional HTTP Basic for scripts) on `all_users`, grants as authorities. `config`: wiring of the use cases. |

### API contract first

The REST API is defined by the OpenAPI contract
[`lexora-infrastructure/src/main/resources/static/openapi/lexora_openapi_v1.yaml`](lexora-infrastructure/src/main/resources/static/openapi/lexora_openapi_v1.yaml).
At build time, `openapi-generator-maven-plugin` (generator `spring`, Spring Boot 4 / Jackson 3) generates from it, into
`target/generated-sources/openapi`:

- one interface per tag in `io.lexora.infrastructure.web.api` (`FoldersApi`, `InvoicesApi`, ...) carrying
  the Spring MVC mappings, status codes and bean validation of the contract;
- the request and response models in `...web.api.model`, suffixed `Dto`.

Each controller implements one generated interface, adds its `@PreAuthorize` grant and maps between the DTOs and the
domain. To change the API: edit the contract, run `mvn compile`, and implement the new or changed methods (the compiler
points at them). The same file is served at `/openapi/lexora_openapi_v1.yaml` and rendered by Scalar at `/scalar`.

Errors are RFC 9457 problem details. Besides the English `detail` (for logs and developers), each one carries a stable
`code` and its `params`, which clients translate, e.g.
`{"status": 422, "code": "VAT_PERIOD_OVERLAP", "params": {"from": "2026-01-01", "to": "2026-06-30", "paidOn": "2026-08-28"}, "detail": "The VAT from …"}`.
The codes are listed in `ErrorCode` (domain) with the meaning of their parameters, and in the contract (`Problem.code`);
`ErrorCodeContractTest` keeps both lists equal. A business rule throws `new DomainException(ErrorCode.X, "English
message").with("param", value)`; a new code must be added to the contract and translated by the front end, which does
not compile until it is.

ArchUnit tests (`ArchitectureTest`) check that the domain and application layers stay free of Spring and JPA.

Documentation:
- [Use cases](docs/use-cases.md) — every legacy page/action mapped to its use case, endpoint and grant.
- [Domain model](docs/domain-model.md) — aggregates and business rules.
- [Data model](docs/data-model.md) — tables, JPA entities, legacy conventions, schema discrepancies.
- [Differences with the PHP application](docs/legacy-behaviour.md) — deliberate changes, PHP defects, open questions.
- [Documents](docs/documents.md) — PDF invoices, requests and reminders with Swiss QR-bills.
- [Database migrations](docs/database-migrations.md) — Liquibase changelog, starting from the legacy MySQL schema; PostgreSQL and the import of the legacy data.

## Stack

Java 21 (builds and runs on 25), Spring Boot 4.1, Spring Data JPA / Hibernate 7, Liquibase 5, OpenHTMLtoPDF and the Swiss QR-bill generator (PDF documents), Spring Security 7, MySQL Connector/J and the PostgreSQL JDBC driver,
openapi-generator 7.26 (contract first), Scalar (API reference); tests with JUnit 6, AssertJ, MockMvc, H2, ArchUnit.

## Deployment

`deploy/` holds the production setups, each with HTTPS and nightly backups, on MySQL 8.4 or PostgreSQL 17:

| | MySQL | PostgreSQL |
|---|---|---|
| **Docker Compose** (`deploy/compose/`), one server, Caddy for HTTPS | `COMPOSE_FILE=compose.yaml:mysql.yaml` | `COMPOSE_FILE=compose.yaml:postgres.yaml` |
| **Kubernetes** (`deploy/k8s/`), ingress-nginx and cert-manager, image `ghcr.io/vondacho/lexora` | overlay `mysql`, MySQL in the namespace | overlay `postgresql`, the cluster's PostgreSQL |

See [deployment](docs/deployment.md) (Docker Compose, and how to choose) and [Kubernetes](docs/kubernetes.md).

Merges to `main` can deploy themselves to Kubernetes: see [deploying from GitHub](docs/kubernetes.md#deploying-from-github).

[Switch-over](docs/go-live.md) lists the steps of the day the office leaves the PHP application.

## Build and test

```bash
mvn verify                      # everything: API, front end (built and unit-tested), one jar
mvn verify -Dfrontend.skip=true # API only, faster; the jar then serves no front end
mvn verify -Ppostgresql         # the Spring tests on PostgreSQL 17 instead of H2 (Docker needed, Testcontainers)
```

`lexora-frontend` is a Maven module too: the build downloads its own Node (version of `.nvmrc`) into
`lexora-frontend/target`, runs `npm ci`, `npm run build` (which regenerates the API client from the contract) and, unless
`-DskipTests`, the Vitest tests. The application is packaged under `META-INF/resources` and
`lexora-infrastructure/target/lexora.jar` serves it next to the API: one jar, one port, one origin, no CORS. Java and
network access to nodejs.org and the npm registry are needed for the first build.

The tests run on an in-memory H2 database created from an H2 copy of the legacy schema; Hibernate validates every
entity against it. With `-Ppostgresql`, the same tests and acceptance scenarios run on PostgreSQL in a container.
`DatabaseImportTest` (MySQL to PostgreSQL, in containers) runs whenever Docker is available, and is skipped otherwise.
With Rancher Desktop, set `DOCKER_HOST=unix://$HOME/.rd/docker.sock` and
`TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`.

Acceptance scenarios describe the office's rules in Gherkin (`lexora-infrastructure/src/test/resources/features`):
Cucumber runs them in `mvn verify` against the REST API, in the same Spring context and H2 database as the API tests
(`AcceptanceTest`; steps in `io.lexora.infrastructure.acceptance`). Each scenario opens its own folder. The report is
`lexora-infrastructure/target/cucumber/backend.html`.

End-to-end scenarios (Cucumber.js, Serenity/JS Screenplay, Playwright) drive the built jar in Chrome: `cd lexora-frontend && npm run e2e` after `mvn package -DskipTests`
(see [the front end's README](lexora-frontend/README.md#end-to-end-tests)).

## Run locally (H2)

No MySQL needed: the `h2` profile runs on a file H2 database that Liquibase creates with the production changelog,
followed by demo data. QR-bills use the sample QR-IBAN of the Swiss guidelines.

| Demo data | |
|---|---|
| User | `demo` / `demo`, every grant |
| Settings | tariffs 200 / 150 per hour, VAT 8.1 %, net tax rate 5.9 %, letter templates for invoices and requests, three reminder templates (reminder, second reminder, formal notice) |
| Overdue invoices | Keller (one reminder sent), Meyer, Bernasconi |
| Overdue advance requests | Favre (half paid by one of the two customers), Girard |
| Folders to invoice | Rochat c. Rochat, Martin & Rossi (partly covered by a cash advance), Dupont c. Dupont, Bernasconi |
| Paid invoices | Pittet c. Pittet (bank transfer), Hug (cash, this month) |
| Office books | standing orders for the rent and the insurance with their payments of this month and the last, phone bills, office supplies, an unpaid membership fee |
| Tutelage | Dubois (tutelle): its own books, with the rent and health insurance as standing orders and two one-off payments |

The dates are relative to the day the database is created: the cases are overdue and the current month has figures.
Delete `~/.lexora/h2` to recreate the data with today's dates.

```bash
mvn install -DskipTests                       # once, and after changes
java -jar lexora-infrastructure/target/lexora.jar --spring.profiles.active=h2
# or: mvn -pl lexora-infrastructure spring-boot:run -Dspring-boot.run.profiles=h2
```

| | |
|---|---|
| The application (log in as `demo` / `demo`) | http://localhost:8080 |
| API reference (try requests with `demo` / `demo`) | http://localhost:8080/scalar |
| H2 console | http://localhost:8080/h2-console — JDBC URL `jdbc:h2:file:~/.lexora/h2/lexora;MODE=MySQL;CASE_INSENSITIVE_IDENTIFIERS=TRUE;AUTO_SERVER=TRUE`, user `sa`, no password |
| Database files | `~/.lexora/h2` (`LEXORA_H2_DIR`); delete the folder to start again from scratch |

```bash
curl -u demo:demo http://localhost:8080/api/folders
curl -u demo:demo http://localhost:8080/api/folders/1/invoice-draft
```

To work on the front end, run it with `ng serve` instead, which reloads on each change, and log in at
http://localhost:4200 (see [lexora-frontend/README.md](lexora-frontend/README.md)):

```bash
cd lexora-frontend && npm install && npm start
```

To try the bank import ("Encaissements"), write a sample camt.054 file paying the open documents of the running API:
`python3 tools/sample-camt054.py` (writes `camt054-demo.xml`; options `--url`, `--user`, `--password`, `--out`).

## Docker

```bash
docker build -t lexora .
docker run -p 8080:8080 -e LEXORA_DB_HOST=... -e LEXORA_DB_NAME=... -e LEXORA_DB_USER=... -e LEXORA_DB_PASSWORD=... lexora
```

The image builds the jar (front end included) in a first stage and runs it as a non-root user on Java 21. Settings are
the environment variables below; images of the brand or a font are mounted, e.g. `-v /etc/lexora:/etc/lexora:ro` with
`LEXORA_BRANDING_LOGO=file:/etc/lexora/logo.svg`. Behind a reverse proxy, forward one host to port 8080 and serve it
over HTTPS: the login sends the password, and each call a token.

## Run on MySQL or PostgreSQL

```bash
export LEXORA_DB_HOST=127.0.0.1 LEXORA_DB_NAME=lexora LEXORA_DB_USER=... LEXORA_DB_PASSWORD=...
java -jar lexora-infrastructure/target/lexora.jar
# PostgreSQL: the whole URL instead of host, port and name
LEXORA_DB_URL=jdbc:postgresql://127.0.0.1:5432/lexora java -jar lexora-infrastructure/target/lexora.jar
```

On an empty database Liquibase creates the tables; to bring the legacy MySQL data into PostgreSQL, see
[database migrations](docs/database-migrations.md#postgresql).

| Variable / property | Default | |
|---|---|---|
| `LEXORA_DB_HOST`, `LEXORA_DB_PORT`, `LEXORA_DB_NAME` | `127.0.0.1`, `3306`, `lexora` | MySQL database of the PHP application |
| `LEXORA_DB_URL` | built from the three above | JDBC URL of the database, e.g. `jdbc:postgresql://host:5432/lexora`; replaces them |
| `LEXORA_DB_USER`, `LEXORA_DB_PASSWORD` | `lexora`, empty | |
| `lexora.security.legacy-password-hashing` | `true` | Keep MD5 for new passwords while the PHP application is in use. Set to `false` afterwards: new passwords use bcrypt and MD5 hashes are upgraded at login. |
| `lexora.security.allowed-origins` | `http://localhost:4200` | CORS origins of the Angular front end |
| `LEXORA_SECURITY_BASIC_AUTH` | `true` | Accept HTTP Basic credentials (scripts, curl); `false` leaves only the token login |
| `LEXORA_SECURITY_TOKEN_SECRET` | random | Key signing the session tokens, at least 32 characters; random means a restart ends every session |
| `lexora.security.token-idle`, `token-max` | `1h`, `8h` | A session ends after this time without activity, and at the latest this time after the login |
| `LEXORA_SECURITY_MAX_FAILURES_PER_ADDRESS` | `30` | Failed logins from one address within 15 minutes, whatever the user names, before it waits five minutes; `0` for no limit |
| `LEXORA_LIQUIBASE_ENABLED` | `true` | Run the database migrations at startup |
| `LEXORA_QR_BILL_IBAN`, `..._CREDITOR_NAME`, `..._STREET`, `..._HOUSE_NUMBER`, `..._POSTAL_CODE`, `..._TOWN` | empty | Creditor of the QR-bills; no QR-bill while the IBAN is empty. See [documents](docs/documents.md). |
| `LEXORA_DOCUMENTS_FONT_FILE` | empty | TrueType font embedded in the documents, or `serif`, `sans-serif`, `monospace` (Helvetica otherwise) |
| `LEXORA_DOCUMENTS_STATEMENT_FONT_FILE` | empty | Font of the honoraries pages, in the same way; the font of the letters when empty |
| `lexora.time-zone` | `Europe/Zurich` | Defines "today" for due dates and default dates |

- API reference: `http://localhost:8080/scalar`, rendered by Scalar from the contract served at `/openapi/lexora_openapi_v1.yaml`
  (usable to generate the Angular client). Both are public.
- Health: `/actuator/health`.
- Every `/api/**` call needs a token or, while `lexora.security.basic-auth` is on, HTTP Basic credentials of an
  `all_users` account; each endpoint requires the same page grant as the legacy page (`GET /api/me` returns the user's
  grants). Only `POST /api/auth/login` and `GET /api/branding/**` are public: the login page uses them.

### Login and sessions

The web application never keeps the password. `POST /api/auth/login` checks it once (same hashes and MD5 → bcrypt
upgrade as before) and answers a signed token (JWT, HS256) that the browser sends as `Authorization: Bearer …`:

- it lasts an hour (`token-idle`); the application renews it (`POST /api/auth/refresh`) after calls made while the
  user works, never beyond eight hours after the login (`token-max`). An hour without activity, or the eighth hour,
  ends the session and the login page says so;
- `POST /api/auth/logout` ends the session on the server: its tokens are refused afterwards. A password change or a
  deleted user ends their sessions too; rights are read from the database on each call, so a change applies at once;
- after five failed logins for one user name within 15 minutes, logins of that name wait five minutes (429).
  Failures over HTTP Basic count too, and Basic calls of that name wait as well. After 30 failures from one address,
  whatever the names, that address waits too (`max-failures-per-address`);
- a new password has at least 12 characters. Each user changes their own (`PUT /api/auth/password`, a click on their
  name in the header); older, shorter ones stay valid until changed;
- logins, failures, pauses and password changes are logged with the user and the address, never an unknown user name:
  it may be a password typed in the wrong field;
- the token holds the user name, a session id, the login time and a fingerprint of the password hash, never rights;
- ended sessions are kept in memory, and without `token-secret` the signing key is random: a restart ends every
  session. Set `LEXORA_SECURITY_TOKEN_SECRET` to keep sessions across restarts.

Each user may add a second factor from their name in the header: a code of an authenticator application (TOTP), or one
of ten recovery codes, is then asked after the password, and HTTP Basic is refused for them. Someone who lost both asks an
administrator (Users screen, "Réinitialiser"). If the only administrator is locked out, delete their row, in lower case, from
`all_users_factors`. The codes depend on the time: the server's clock must be right.

HTTP Basic stays accepted for scripts and curl while `lexora.security.basic-auth` is true; set it to `false` in
production when no script needs it.

Example:

```bash
curl -u user:password http://localhost:8080/api/folders?name=Dup
curl -u user:password http://localhost:8080/api/debtors/overview
```

## Branding

Each installation shows its own brand: name of the office, tagline, colours, logo and browser icon. These are deployment
settings, read at startup (a change needs a restart), with no rebuild of the API or the front end. The front end loads
them from `GET /api/branding` before its first page, applies the colours (lighter tints and borders are derived from the
main colour), and shows the logo, name and tagline in the header and on the login page; the page titles end with the
name. The PDFs give the product name as their producer; what they print (header and footer images, city, signature,
QR-bill creditor) stays under `lexora.documents` ([documents](docs/documents.md)).

| Property (environment variable) | Default | Meaning |
|---|---|---|
| `lexora.branding.product-name` (`LEXORA_BRANDING_PRODUCT_NAME`) | `Lexora` | Name of the product |
| `lexora.branding.office-name` (`LEXORA_BRANDING_OFFICE_NAME`) | none | Name of the office, shown instead of the product name |
| `lexora.branding.tagline-fr`, `tagline-en` (`LEXORA_BRANDING_TAGLINE_FR`, `_EN`) | none | Line next to the name; the French one is used in English when there is no English one |
| `lexora.branding.accent-color` (`LEXORA_BRANDING_ACCENT_COLOR`) | `#1d5fb4` | Main colour: buttons, links, selection |
| `lexora.branding.accent-dark-color` (`LEXORA_BRANDING_ACCENT_DARK_COLOR`) | 78 % of the main colour | Hover and pressed states |
| `lexora.branding.logo` (`LEXORA_BRANDING_LOGO`) | monogram | `file:` path of an SVG, PNG, JPEG or WebP image; without it, the first letter of the name on the main colour |
| `lexora.branding.logo-includes-name` (`LEXORA_BRANDING_LOGO_INCLUDES_NAME`) | `false` | The logo is a wordmark: the header shows it wider and does not repeat the name |
| `lexora.branding.favicon` (`LEXORA_BRANDING_FAVICON`) | monogram | `file:` path of an ICO, SVG or PNG icon |

The application does not start when a colour is not `#rrggbb` or an image is missing or of another type, so a typo
shows at deployment, not as a broken page. Example, in a `config/application.yml` beside the jar (read by Spring Boot
at startup, on top of the built-in settings) or as environment variables:

```yaml
lexora:
  branding:
    office-name: Étude Exemple
    tagline-fr: juriste & médiatrice
    tagline-en: lawyer & mediator
    accent-color: "#7a1f5c"
    logo: file:/etc/lexora/logo.svg
    favicon: file:/etc/lexora/favicon.ico
```

The images are served at `/api/branding/logo` and `/api/branding/favicon` with a version in their URL that changes with
the file, so browsers keep them a day without showing an old logo after a change. The tagline is set in `application.yml`;
start the H2 demo with e.g. `LEXORA_BRANDING_OFFICE_NAME="Étude Exemple" LEXORA_BRANDING_ACCENT_COLOR="#7a1f5c"` to
see a brand.

## Before production

1. Compare the production schema (`SHOW CREATE TABLE`) with the baseline
   [`0001-legacy-schema-mysql.sql`](lexora-infrastructure/src/main/resources/db/changelog/changes/sql/0001-legacy-schema-mysql.sql), and read
   [what happens at the first start](docs/database-migrations.md#first-start-on-the-production-database).
2. Answer the [open questions](docs/legacy-behaviour.md#open-questions), if new ones have come up.
3. Set `LEXORA_SECURITY_BASIC_AUTH=false` once no script needs HTTP Basic.

The tables are converted from MyISAM to InnoDB by the migration `0012-legacy-tables-innodb` at the first start, which
makes multi-table operations atomic. [Deployment](docs/deployment.md) and [switch-over](docs/go-live.md) cover the rest.
