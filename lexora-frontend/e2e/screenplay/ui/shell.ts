import { By, PageElement, PageElements, Text } from '@serenity-js/web';
import { includes } from '@serenity-js/assertions';

/** What every screen has around its content: header, menu, title. */
export const Shell = {
  logout: (label = 'Se déconnecter') => PageElement.located(By.role('button', { name: label })).describedAs(`the « ${label} » button`),
  title: () => PageElements.located(By.css('main h1')).first().describedAs('the screen title'),
  problems: () => PageElements.located(By.css('main .problem')).describedAs('the problems shown'),
  menuLinks: () => PageElements.located(By.css('nav.nav a')).describedAs('the links of the menu'),
  languageToggle: () => PageElements.located(By.role('button', { name: /^EN$|English/ })).first().describedAs('the language button'),
  search: () => PageElement.located(By.role('combobox')).describedAs('the search field'),
  searchResult: (text: string) =>
    PageElements.located(By.role('option')).where(Text, includes(text)).first().describedAs(`the search result « ${text} »`),
};
