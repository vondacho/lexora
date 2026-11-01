import { By, PageElement } from '@serenity-js/web';

/** « Dossiers »: the list and the form opening a folder. */
export const FoldersScreen = {
  newFolder: () => PageElement.located(By.role('button', { name: '+ Nouveau dossier' })).describedAs('the « Nouveau dossier » button'),
  folderName: () => PageElement.located(By.id('new-folder-name')).describedAs('the folder name'),
  clientFirstName: () => PageElement.located(By.id('new-customer-first')).describedAs('the first name of the client'),
  clientLastName: () => PageElement.located(By.id('new-customer-last')).describedAs('the last name of the client'),
  open: () => PageElement.located(By.role('button', { name: 'Ouvrir le dossier' })).describedAs('the « Ouvrir le dossier » button'),
};
