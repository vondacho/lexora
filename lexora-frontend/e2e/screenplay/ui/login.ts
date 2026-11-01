import { By, PageElement } from '@serenity-js/web';

/** « Connexion ». */
export const LoginForm = {
  username: () => PageElement.located(By.id('username')).describedAs('the user name field'),
  password: () => PageElement.located(By.id('password')).describedAs('the password field'),
  submit: () => PageElement.located(By.role('button', { name: 'Se connecter' })).describedAs('the login button'),
  error: () => PageElement.located(By.role('alert')).describedAs('the login error'),
};
