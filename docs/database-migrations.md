# Database migrations

The schema is versioned with **Liquibase**, run by Spring Boot at startup before Hibernate.

```
lexora-infrastructure/src/main/resources/db/changelog/
├── db.changelog-master.yaml                  includes every change, in order
└── changes/
    ├── 0001-legacy-schema.yaml               baseline: the schema inherited from the PHP application
    ├── 0002-invo-models-single-page.yaml     columns added by the PHP application in 2024
    ├── 0003-tickets-issued-for-documents.yaml slips record the invoice / request they were issued for
    ├── 0004-migrate-legacy-ticket-links.yaml  copies invo_invoices_tickets / invo_requests_tickets into them
    ├── 0005-vat-payments.yaml                 table book_vat_payments; grant booking:vat_payment to tax_summary holders
    ├── 0006-vat-payment-expense.yaml          book_vat_payments.vat_expense_id: the office expense booked for each VAT payment
    ├── 0007-bank-entries.yaml                 table invo_bank_entries: bank transactions already imported from camt.054
    ├── 0008 … 0011                            corrections of the legacy data (production data of July 2023)
    ├── 0012-legacy-tables-innodb.yaml         MyISAM to InnoDB, MySQL only
    └── sql/
        ├── 0001-legacy-schema-mysql.sql      legacy DDL (2023 dump, MyISAM), for MySQL / MariaDB
        ├── 0001-legacy-schema-h2.sql         H2 equivalent, for tests and local development
        └── 0001-legacy-schema-postgresql.sql PostgreSQL equivalent, for a new database the legacy data is imported into
```

The same changelog runs on MySQL, PostgreSQL and H2. Where they differ, a change set or a changelog property is
limited to some databases with `dbms` (the baseline, `flag.type` of `0002`, `0012`, and `lexora.database` of the master
changelog).

Liquibase records what it applied in two tables it creates in the same database: `DATABASECHANGELOG` and
`DATABASECHANGELOGLOCK`. The PHP application ignores them.

## How the baseline works

| Database | `0001` legacy schema | `0002` single page columns |
|---|---|---|
| Production (tables already there) | marked as applied (`MARK_RAN`), nothing executed | marked as applied, nothing executed |
| Copy of the 2023 dump | marked as applied | executed: adds the columns |
| Empty database | executed: creates the 24 tables | executed |

The checks query `information_schema` directly (`sqlCheck`), so they behave the same on MySQL, PostgreSQL and H2: they
look in `${lexora.database}`, `DATABASE()` on MySQL and H2 and `current_schema()` on PostgreSQL (Liquibase leaves
preconditions out of the checksums, so this property changed none of them).
`LiquibaseBaselineTest` proves the first line: on an existing legacy database, both change sets are only recorded,
the data is untouched, and a second run does nothing.

## First start on the production database

1. Back up the database.
2. The database user needs `CREATE`, `ALTER` and `INDEX` privileges for the first start (Liquibase creates its two
   tables) and for any later structural change.
3. Start the application: the log shows the two change sets marked as run. Check with
   `SELECT id, exectype FROM DATABASECHANGELOG;`
4. To start without migrating (e.g. a read-only user), set `LEXORA_LIQUIBASE_ENABLED=false`.

## PostgreSQL

On an empty PostgreSQL database the changelog creates the same 26 tables: `0001-legacy-schema-postgresql` runs instead
of the MySQL baseline, and `0012` is skipped. Type mapping: `int(11) AUTO_INCREMENT` to `SERIAL`, `tinyint(1)` flags to
`BOOLEAN`, other `tinyint` to `SMALLINT`, `float` to `REAL`, `text` to `TEXT`. Names are unquoted, so PostgreSQL folds
them to lower case (`fold_waytoouroffice`), and so does Hibernate's SQL.

The legacy data moves with the import built into the jar (`DatabaseImport`, procedure in [Kubernetes](kubernetes.md)):

```bash
# from: the MySQL copy of the legacy data; the target is the application's own database, which must be empty
java -jar lexora.jar --server.port=0 \
  --lexora.import.from=jdbc:mysql://old-host:3306/mabecoju --lexora.import.username=… --lexora.import.password=… \
  --spring.datasource.url=jdbc:postgresql://host:5432/lexora --spring.datasource.username=lexora --spring.datasource.password=…
```

1. Liquibase creates the tables in PostgreSQL, as at any start.
2. The MySQL source is brought up to date with the same changelog, as at the first start of Lexora on it: the data
   corrections (`0004`, `0008` to `0011`) apply to the legacy rows before the copy. Use a copy of the database, not the
   one the PHP application still uses.
3. The import refuses a target holding any row, and a source whose tables or columns differ from the target's.
4. Each column is read as the type of its target column: flags as booleans, zero dates (`0000-00-00`) as null.
5. One transaction: every table is copied, the id sequences continue after the highest id, and the rows are counted on
   both sides; if anything fails, nothing is written. The log lists the rows per table, the exit code is 0 or 1.

`DatabaseImportTest` runs it from MySQL 8.4 to PostgreSQL 17, in containers.

## Local H2 database

The `h2` profile applies `db/changelog-h2.yaml`: the master changelog, then the demo data, H2 only:

| Change set | Content |
|---|---|
| `h2-demo-data` | `db/h2/demo-data.sql`: demo user, defaults, folder Dupont c. Dupont, letter templates |
| `h2-demo-vat-payment-grant` | grant `booking:vat_payment` of the demo user |
| `h2-demo-folders` | `db/h2/demo-folders.sql`: folders for the home page (overdue invoices and requests, folders to invoice, payments, advances, office books), dated relative to the creation day; skipped (marked as run) when one of its folder names already exists |

| `h2-demo-shares` | `db/h2/demo-shares.sql`: shares of the single-customer demo invoices and request, which `h2-demo-folders` created without (statements, receipts and QR-bills work per customer) |
| `h2-demo-recall-templates` | `db/h2/demo-recall-templates.sql`: a second reminder and a formal notice; skipped when templates with these names exist |

Change sets already applied are never edited: their checksum would no longer match on existing local databases. Add a
new change set instead. Tests use `db/changelog-test.yaml` (master changelog + test fixtures) on an
in-memory H2 database. See the README to run locally.

## Adding a change

1. Create `changes/NNNN-short-description.yaml` with one or more change sets (`id: NNNN-...`, `author: <your name>`).
   Prefer Liquibase changes (`addColumn`, `createIndex`, ...) to raw SQL; use `dbms` or changelog properties when MySQL,
   PostgreSQL and H2 need different types (see `0002`, which maps a flag to `tinyint(1)` on MySQL and `boolean` on H2 and
   PostgreSQL). Raw SQL must run on all three: no backquotes, no MySQL-only functions, and index names unique in the
   whole schema (PostgreSQL), not only in their table.
2. Include it at the end of `db.changelog-master.yaml`.
3. Update the JPA entity; `mvn verify` validates the entities against the migrated H2 schema, and
   `mvn verify -Ppostgresql` against PostgreSQL (CI runs both).
4. Never modify a change set once applied somewhere: add a new one. Liquibase rejects edited change sets (checksums).
5. While the PHP application still runs on the same database, keep changes backward compatible for it
   (add columns with defaults, do not rename or drop what it uses).

## Candidate changes

- Drop `invo_invoices_tickets`, `invo_requests_tickets` and `invo_recalls` once the PHP application is retired
  (their data was migrated by 0004).
- `DECIMAL(10,2)` for amounts, foreign keys once orphans are cleaned up.
