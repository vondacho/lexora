import { By, PageElement } from '@serenity-js/web';

/** « Double authentification », below the change of password. */
export const SecondFactorForm = {
  password: () => PageElement.located(By.id('factor-password')).describedAs('the password field of the second factor'),
  prepare: () => PageElement.located(By.role('button', { name: 'Configurer' })).describedAs('the set-up button'),
  qrCode: () => PageElement.located(By.css('img.qr')).describedAs('the QR code'),
  secret: () => PageElement.located(By.css('.secret')).describedAs('the key of the second factor'),
  code: () => PageElement.located(By.id('factor-code')).describedAs('the first code field'),
  enable: () => PageElement.located(By.role('button', { name: 'Activer' })).describedAs('the activation button'),
  recoveryCode: () => PageElement.located(By.css('.codes li:first-child')).describedAs('the first recovery code'),
};
