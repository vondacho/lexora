import { By, PageElement } from '@serenity-js/web';

/** « Mot de passe », opened from the user's name in the header. */
export const PasswordForm = {
  link: () => PageElement.located(By.css('a[href="/mot-de-passe"]')).describedAs('the link to change the password'),
  current: () => PageElement.located(By.id('pw-current')).describedAs('the current password field'),
  next: () => PageElement.located(By.id('pw-next')).describedAs('the new password field'),
  repeat: () => PageElement.located(By.id('pw-repeat')).describedAs('the repeated password field'),
  submit: () => PageElement.located(By.role('button', { name: 'Changer le mot de passe' })).describedAs('the change button'),
  confirmation: () => PageElement.located(By.role('status')).describedAs('the confirmation'),
};
