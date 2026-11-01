import { expect, test as base, type Page } from '@playwright/test';

export { expect };

/** The demo user of the H2 profile, who has every grant. */
export const DEMO = { username: 'demo', password: 'demo' };

/**
 * `page` fails the test when the browser logs an error or a script throws, and `loggedIn` is a page already
 * past the login screen.
 */
export const test = base.extend<{ consoleErrors: string[]; loggedIn: Page }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (m) => {
        // a refused login or an expected 4xx is shown on the page; the browser still logs the failed request
        if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) errors.push(m.text());
      });
      page.on('pageerror', (e) => errors.push(e.message));
      await use(errors);
      expect(errors, 'errors in the browser console').toEqual([]);
    },
    { auto: true },
  ],
  loggedIn: async ({ page }, use) => {
    await login(page);
    await use(page);
  },
});

/** Logs in on the login page; each test has a new browser profile, so the application starts in French. */
export async function login(page: Page, user = DEMO): Promise<void> {
  await page.goto('/connexion');
  await page.getByLabel('Nom d’utilisateur').fill(user.username);
  await page.getByLabel('Mot de passe').fill(user.password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/a-traiter$/);
}

/** Today as yyyy-mm-dd in the browser's time zone. */
export function today(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' });
}

/** The API as the logged-in user of the page, to prepare data the screens are then checked against. */
export async function apiOf(page: Page) {
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem('lexora.session') ?? '{}').token as string);
  const headers = { Authorization: `Bearer ${token}` };
  const call = async <T>(method: 'get' | 'post', url: string, data?: unknown): Promise<T> => {
    const response = await page.request[method](url, { headers, data });
    expect(response.ok(), `${method.toUpperCase()} ${url}: ${response.status()} ${await response.text()}`).toBe(true);
    return (await response.json()) as T;
  };
  return { get: <T>(url: string) => call<T>('get', url), post: <T>(url: string, data: unknown) => call<T>('post', url, data) };
}
