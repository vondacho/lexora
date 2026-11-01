import { expect, test } from './fixtures';

/** Every screen of the main navigation, with the title it shows. */
const screens: [path: string, title: RegExp][] = [
  ['/a-traiter', /./],
  ['/dossiers', /^Dossiers$/],
  ['/dossiers/2', /./],
  ['/debiteurs', /Débiteurs/],
  ['/debiteurs/payes', /Documents payés/],
  ['/encaissements', /./],
  ['/depenses', /Dépenses/],
  ['/tva', /TVA/],
  ['/syntheses', /Synthèses/],
  ['/modeles', /Modèles/],
  ['/parametres', /Paramètres/],
  ['/utilisateurs', /Utilisateurs/],
];

for (const [path, title] of screens) {
  test(`${path} opens`, async ({ loggedIn: page }) => {
    await page.goto(path);
    await expect(page.locator('main h1').first()).toHaveText(title);
    await expect(page.locator('main .problem')).toHaveCount(0);
  });
}

test('a folder number that does not exist says so', async ({ loggedIn: page }) => {
  for (const id of ['99999', 'abc']) {
    await page.goto(`/dossiers/${id}`);
    await expect(page.locator('main h1')).toHaveText('Dossier introuvable');
  }
});

test('the menu goes from screen to screen without reloading', async ({ loggedIn: page }) => {
  const nav = page.getByRole('navigation', { name: /./ }).first();
  for (const link of await nav.getByRole('link').all()) {
    await link.click();
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect(link).toHaveAttribute('aria-current', 'page');
  }
});

test('the header search finds a folder', async ({ loggedIn: page }) => {
  // the button only shows on a phone; on a desk the field is always there
  await page.getByRole('combobox').fill('Dubois');
  await page.getByRole('option', { name: /Dubois/ }).first().click();
  await expect(page).toHaveURL(/\/dossiers\/\d+/);
  await expect(page.locator('main h1')).toContainText('Dubois');
});

test('the application switches to English', async ({ loggedIn: page }) => {
  await page.getByRole('button', { name: /^EN$|English/ }).first().click();
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
});
