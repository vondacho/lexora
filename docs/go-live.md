# Switch-over from the PHP application

The day the office moves from the PHP application to Lexora. The PHP server and its database are not modified: if
anything goes wrong, the office goes on with the PHP application as before.

The checklist is the same for every deployment. Only step 3, loading the dump, depends on it: Docker Compose or
Kubernetes, with MySQL or PostgreSQL ([deployment](deployment.md)).

## A week before

- [ ] **Server ready.** Install it as in [deployment](deployment.md) or [Kubernetes](kubernetes.md), with the real domain, and run it on an empty database: the certificate is obtained and the application is healthy.
- [ ] **Rehearsal.** Run the steps below with a fresh dump of production. Then check the figures against the PHP application:
  - **Débiteurs:** folders to invoice, open invoices;
  - **Décompte TVA:** the last periods;
  - a few busy folders.

  Then wipe the database again.
- [ ] **Off-site backups.** Their copy is set up, and a restore test passes.
- [ ] **Office data.** QR-bill account, logo and font are in the deployment's settings (`deploy/compose/.env` and `config/`, or `deploy/k8s`). A test invoice prints with its QR-bill.
- [ ] **Users told.** The office knows the new address and the day. Each user keeps their user name and password.

## The day

1. **Freeze the PHP application.** Ask the users to log out, then make it read-only: stop its web server, or block the users by moving `presentation/` aside.
2. **Dump** on the old server. The tables are MyISAM, so the lock keeps the dump consistent:

   ```bash
   mysqldump -u root -p --lock-all-tables --routines --triggers mabecoju > mabecoju-golive.sql
   ```

   Without `--databases`, the dump holds no `CREATE DATABASE`/`USE` and can be loaded into `lexora`.
3. **Load it** into Lexora's database, which must be empty, with Lexora stopped:
   - Docker Compose, MySQL or PostgreSQL: [deployment, switch-over](deployment.md#switch-over);
   - Kubernetes, MySQL or PostgreSQL: [Kubernetes, switch-over](kubernetes.md#switch-over).

   With MySQL the dump is loaded as it is, and Liquibase brings it up to date at the next start. With PostgreSQL the
   import does the same on a temporary MySQL, then copies the data. It took under a minute with the dump of July 2023 on MySQL.
4. **Check**, logged in as a user of the office:
   - [ ] « Débiteurs & rappels » shows the same totals as the PHP « Débiteurs - Ouverts ». PHP's total of the requests also counts settled requests, see [legacy behaviour](legacy-behaviour.md).
   - [ ] « Décompte TVA » for the last period equals the PHP tax summary.
   - [ ] Three busy folders show their sessions, invoices and payments.
   - [ ] An invoice prints with its QR-bill.
5. **Back up** ("Backup now" of the deployment's page). This is the first backup of the new application.
6. **Open:** the office uses the new address.

## If it goes wrong

Before step 6, nothing has changed for the office: restart the PHP application and plan again. After a few days of
use in Lexora, going back would lose what was entered since. Fix forward instead, with the nightly backups as a
safety net.

## After

- [ ] Keep the old server and its last dump read-only for a few months, then archive the dump.
- [ ] The PHP application's printed PDFs (folder directories of the old server) stay on the old server until it is decided what to keep. This step is postponed.
- [ ] The legacy link tables (`invo_invoices_tickets`, `invo_requests_tickets`) can be dropped in a later migration.
