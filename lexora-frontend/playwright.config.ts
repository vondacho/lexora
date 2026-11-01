import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests of the whole application: the single jar (API + this frontend) on a fresh in-memory H2
 * database with the demo data. Build the jar first (`mvn package -DskipTests` at the root), then `npm run e2e`.
 * E2E_JAR names another jar, E2E_PORT another port than 8081. Set E2E_BASE_URL to test an application already
 * running instead, e.g. `ng serve` with its proxy: the tests change data, so never point it at a database that matters.
 */
const external = process.env['E2E_BASE_URL'];
const jar = process.env['E2E_JAR'] ?? '../lexora-infrastructure/target/lexora.jar';
const port = Number(process.env['E2E_PORT'] ?? 8081);
const baseURL = external ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  // one database for the whole run: the files run one after the other
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    // the Chrome installed on the machine: no browser download needed
    channel: process.env['E2E_CHANNEL'] ?? 'chrome',
    locale: 'fr-CH',
    timezoneId: 'Europe/Zurich',
    viewport: { width: 1366, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: external
    ? undefined
    : {
        command: [
          `java -jar "${jar}"`,
          '--spring.profiles.active=h2',
          `--server.port=${port}`,
          // a new database for each run, not the one in ~/.lexora
          '--spring.datasource.url="jdbc:h2:mem:e2e;MODE=MySQL;CASE_INSENSITIVE_IDENTIFIERS=TRUE;DB_CLOSE_DELAY=-1"',
          '--spring.h2.console.enabled=false',
        ].join(' '),
        url: `${baseURL}/api/branding`,
        timeout: 120_000,
        reuseExistingServer: false,
        stdout: 'ignore',
        stderr: 'pipe',
      },
});
