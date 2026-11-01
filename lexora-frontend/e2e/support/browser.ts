import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { baseURL } from './application';

/**
 * One Chrome for the run, and for each scenario a fresh browser context (new session storage, cookies and language)
 * with one tab. The tab records the errors the page logs: a scenario fails when there is any.
 */
let browser: Browser | undefined;
let scene: { context: BrowserContext; page: Page; errors: string[] } | undefined;

export async function launchBrowser(): Promise<void> {
  // the Chrome installed on the machine: no browser download needed (E2E_CHANNEL=chromium for Playwright's own)
  browser = await chromium.launch({ channel: process.env['E2E_CHANNEL'] ?? 'chrome', headless: process.env['E2E_HEADED'] !== '1' });
}

export async function closeBrowser(): Promise<void> {
  await browser?.close();
}

export async function openScene(): Promise<void> {
  if (!browser) throw new Error('The browser is not launched');
  const context = await browser.newContext({
    baseURL,
    locale: 'fr-CH',
    timezoneId: 'Europe/Zurich',
    viewport: { width: 1366, height: 900 },
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('console', (message) => {
    // a refused login or an expected 4xx is shown on the page; the browser still logs the failed request
    if (message.type() === 'error' && !/status of 4\d\d/.test(message.text())) errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  // PDFs open in a new tab: close it, the scenario checks the response instead
  context.on('page', (opened) => opened !== page && void opened.close());
  scene = { context, page, errors };
}

export async function closeScene(): Promise<void> {
  await scene?.context.close();
  scene = undefined;
}

/** The scenario's tab, given to the actors' BrowseTheWebWithPlaywright ability. */
export function scenePage(): Page {
  if (!scene) throw new Error('No scenario is running');
  return scene.page;
}

/** What the page logged as errors since the scenario started. */
export function browserErrors(): string[] {
  return scene?.errors ?? [];
}
