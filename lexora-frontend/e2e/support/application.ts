import { spawn, type ChildProcess } from 'node:child_process';

/**
 * The application under test: the single jar (API + this frontend) on a fresh in-memory H2 database with the demo
 * data, started once for the whole run. Build it first (`mvn package -DskipTests` at the root).
 *
 * - E2E_JAR: another jar than ../lexora-infrastructure/target/lexora.jar
 * - E2E_PORT: another port than 8081
 * - E2E_BASE_URL: test an application already running instead (the scenarios change data: never a database that matters)
 */
const external = process.env['E2E_BASE_URL'];
const port = Number(process.env['E2E_PORT'] ?? 8081);
export const baseURL = (external ?? `http://localhost:${port}`).replace(/\/$/, '');

let server: ChildProcess | undefined;

export async function startApplication(): Promise<void> {
  if (!external) {
    const jar = process.env['E2E_JAR'] ?? '../lexora-infrastructure/target/lexora.jar';
    server = spawn('java', [
      '-jar', jar,
      '--spring.profiles.active=h2',
      `--server.port=${port}`,
      // a new database for each run, not the one in ~/.lexora
      '--spring.datasource.url=jdbc:h2:mem:e2e;MODE=MySQL;CASE_INSENSITIVE_IDENTIFIERS=TRUE;DB_CLOSE_DELAY=-1',
      '--spring.h2.console.enabled=false',
    ], { stdio: ['ignore', 'ignore', 'inherit'] });
    server.on('exit', (code) => {
      if (code !== null && code !== 0 && code !== 143) console.error(`The application stopped with code ${code}`);
    });
  }
  await waitUntilUp(`${baseURL}/api/branding`, 120_000);
}

export async function stopApplication(): Promise<void> {
  if (server && server.exitCode === null) {
    const stopped = new Promise((resolve) => server!.once('exit', resolve));
    server.kill();
    await stopped;
  }
}

async function waitUntilUp(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (server && server.exitCode !== null) throw new Error(`The application did not start (exit code ${server.exitCode})`);
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${url} did not answer within ${timeoutMs / 1000} s`);
}
