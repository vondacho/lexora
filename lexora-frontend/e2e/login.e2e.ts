import { DEMO, expect, login, test } from './fixtures';

test('a wrong password is refused with a message', async ({ page }) => {
  await page.goto('/connexion');
  await page.getByLabel('Nom d’utilisateur').fill('demo');
  await page.getByLabel('Mot de passe').fill('not the password');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('alert')).toHaveText('Nom d’utilisateur ou mot de passe incorrect.');
  await expect(page).toHaveURL(/\/connexion/);
});

test('a page asked before logging in opens after the login', async ({ page }) => {
  await page.goto('/debiteurs');
  await expect(page).toHaveURL(/\/connexion/);
  await page.getByLabel('Nom d’utilisateur').fill(DEMO.username);
  await page.getByLabel('Mot de passe').fill(DEMO.password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/debiteurs$/);
});

test('the browser keeps a token, never the password, and a reload keeps the session', async ({ page }) => {
  await login(page);
  const stored = await page.evaluate(() => JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage }));
  expect(stored).toContain('token');
  expect(stored).not.toMatch(/password|basic/i);
  await page.reload();
  await expect(page).toHaveURL(/\/a-traiter$/);
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
});

test('logging out ends the session on the server', async ({ page, request }) => {
  await login(page);
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem('lexora.session') ?? '{}').token as string);
  const me = () => request.get('/api/me', { headers: { Authorization: `Bearer ${token}` } });
  expect((await me()).status()).toBe(200);

  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/connexion/);
  expect((await me()).status()).toBe(401);
});
