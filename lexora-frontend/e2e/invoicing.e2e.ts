import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** The value of a figure tile at the top of the folder screen. */
const tile = (page: Page, label: string) =>
  page.locator('.tile').filter({ has: page.locator('.label', { hasText: new RegExp(`^${label}$`) }) }).locator('.value');

/** The amount in a text such as "Émettre la facture de 225.00", as written by the chf pipe. */
const amountIn = (text: string) => /([\d'’]+\.\d{2})/.exec(text)?.[1] ?? '';

test('a folder from opening to the paid invoice', async ({ loggedIn: page }) => {
  const name = `E2E Martin ${Date.now() % 100000}`;

  // open a folder with its first client
  await page.goto('/dossiers');
  await page.getByRole('button', { name: '+ Nouveau dossier' }).click();
  await page.locator('#new-folder-name').fill(name);
  await page.locator('#new-customer-first').fill('Anne');
  await page.locator('#new-customer-last').fill('Martin');
  await page.getByRole('button', { name: 'Ouvrir le dossier' }).click();
  await expect(page).toHaveURL(/\/dossiers\/\d+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  const folderUrl = page.url();

  // record a session
  await page.locator('#q-min').fill('90');
  await page.locator('#q-label').fill('Séance de médiation');
  const sessionAmount = amountIn(await page.locator('.quick .total').innerText());
  expect(sessionAmount).not.toBe('');
  await page.getByRole('button', { name: 'Ajouter la séance' }).click();
  await expect(page.locator('.quick ~ .saved')).toContainText('ajoutée');
  await expect(tile(page, 'À facturer')).toContainText(sessionAmount);

  // invoice it
  await page.getByRole('button', { name: 'Facturer', exact: true }).click();
  const issue = page.getByRole('button', { name: /^Émettre la facture de/ });
  const net = amountIn(await issue.innerText());
  await issue.click();
  await expect(page.getByRole('status').filter({ hasText: 'Facture émise' })).toBeVisible();
  await expect(tile(page, 'À facturer')).toContainText('0.00');
  await expect(tile(page, 'Dû par les clients')).toContainText(net);

  // print it: the server answers with a PDF
  const detail = page.locator('lx-item-detail');
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText(/^Facture F-\d+$/);
  const invoiceRef = (await detail.getByRole('heading', { level: 2 }).innerText()).replace('Facture ', '');
  const [pdf] = await Promise.all([
    page.waitForResponse((r) => /\/api\/invoices\/\d+\/document$/.test(r.url())),
    page.context().waitForEvent('page').then((tab) => tab.close()).catch(() => undefined),
    detail.getByRole('button', { name: 'Ouvrir le PDF' }).click(),
  ]);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()['content-type']).toContain('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  // the client pays it in cash
  await page.getByRole('button', { name: '+ Paiement' }).click();
  await page.getByRole('button', { name: /^Martin Anne|^Anne Martin/ }).click();
  await page.locator('#pay-amount').fill(net.replace(/['’]/g, ''));
  await expect(page.locator('lx-payment-composer')).toContainText(invoiceRef);
  await page.getByRole('button', { name: /^Enregistrer .* comptant$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Paiement enregistré.' })).toBeVisible();
  await expect(tile(page, 'Dû par les clients')).toContainText('0.00');

  // it is listed among the paid documents, with a link back to the folder
  await page.goto('/debiteurs/payes');
  const row = page.getByRole('row').filter({ hasText: name });
  await expect(row).toContainText(invoiceRef);
  await row.getByRole('link', { name: invoiceRef }).click();
  await expect(page).toHaveURL(new RegExp(folderUrl.replace(/.*(\/dossiers\/\d+)$/, '$1') + '\\?element=f\\d+$'));
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText(`Facture ${invoiceRef}`);
});

test('an invoice is corrected, settled and reopened', async ({ loggedIn: page }) => {
  await page.goto('/dossiers/2?element=f1');
  const detail = page.locator('lx-item-detail');
  await expect(detail.getByRole('heading', { level: 2 })).toHaveText('Facture F-1');

  await detail.getByRole('button', { name: 'Modifier', exact: true }).click();
  const editor = page.locator('lx-item-editor');
  await expect(editor.getByRole('heading', { level: 2 })).toHaveText('Modifier la facture F-1');
  const before = await editor.locator('tr.total td').nth(1).innerText();
  await page.locator('#ed-discount').fill('20');
  await expect(editor.locator('tr.total td').nth(1)).not.toHaveText(before);
  await editor.getByRole('button', { name: 'Enregistrer' }).first().click();
  await expect(page.getByRole('status').filter({ hasText: 'Modifications enregistrées.' })).toBeVisible();
  await expect(detail).toContainText('Rabais');

  await detail.getByRole('button', { name: 'Modifier', exact: true }).click();
  await editor.getByRole('button', { name: /^Solder/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Document soldé.' })).toBeVisible();
  await expect(detail).toContainText('Payée le');

  await detail.getByRole('button', { name: 'Rouvrir' }).click();
  await detail.getByRole('button', { name: 'Confirmer la réouverture' }).click();
  await expect(detail).toContainText('Reste dû');
});

test('an invoiced session cannot be edited', async ({ loggedIn: page }) => {
  await page.goto('/dossiers/2?element=h3');
  const detail = page.locator('lx-item-detail');
  await expect(detail.getByRole('heading', { level: 2 })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Modifier', exact: true })).toHaveCount(0);
});
