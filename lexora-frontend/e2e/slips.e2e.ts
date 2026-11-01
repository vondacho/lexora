import { apiOf, expect, test, today } from './fixtures';

test('a request paid with a slip: the slip shows the advance, the request is among the paid documents', async ({ loggedIn: page }) => {
  // a folder with a request of 500.- paid by an advance received with its slip
  const api = await apiOf(page);
  const name = `E2E Rochat ${Date.now() % 100000}`;
  const opened = await api.post<{ folder: { id: number }; firstCustomer: { id: number } }>('/api/folders', {
    folder: { type: 'INVOICING', name },
    firstCustomer: { firstName: 'Léa', lastName: 'Rochat' },
  });
  const folderId = opened.folder.id;
  const customerId = opened.firstCustomer.id;
  const request = await api.post<{ id: number }>(`/api/folders/${folderId}/advance-requests`, {
    date: today(),
    delayDays: 10,
    amount: 500,
    shares: [{ customerId, amount: 500 }],
  });
  const slip = await api.post<{ id: number }>(`/api/folders/${folderId}/tickets`, {
    reference: '210000000003139471430009017',
    requestId: request.id,
    customerId,
  });
  await api.post(`/api/folders/${folderId}/advances`, { requestId: request.id, customerId, date: today(), amount: 500, ticketId: slip.id });

  // the slip says what was received with it, and leads to the advance
  await page.goto(`/dossiers/${folderId}`);
  const panel = page.locator('lx-tickets-panel');
  await panel.getByText('Bulletins de versement').click();
  await expect(panel.locator('.number')).toHaveText('21 00000 00003 13947 14300 09017');
  const use = panel.getByRole('button', { name: new RegExp(`encaissé le .* : 500\\.00 pour P-${request.id}`) });
  await expect(use).toBeVisible();
  await use.click();
  await expect(page.locator('lx-item-detail h2')).toContainText('Avance');

  // the request is listed among the paid documents, under "Provisions" but not under "Factures"
  await page.goto('/debiteurs/payes');
  const reference = `P-${request.id}`;
  await expect(page.getByRole('row').filter({ hasText: name })).toContainText(reference);
  await page.getByRole('button', { name: 'Factures', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: name })).toHaveCount(0);
  await page.getByRole('button', { name: 'Provisions', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: name });
  await expect(row).toContainText('1 avance');
  await row.getByRole('link', { name: reference }).click();
  await expect(page).toHaveURL(new RegExp(`/dossiers/${folderId}\\?element=p${request.id}$`));
  await expect(page.locator('lx-item-detail h2')).toContainText(reference);
});
