import { commonEn } from './common.i18n';
import { templatesEn } from '../features/templates/templates.i18n';
import { summariesEn } from '../features/summaries/summaries.i18n';
import { vatEn } from '../features/vat/vat.i18n';
import { expensesEn } from '../features/expenses/expenses.i18n';
import { bankEn } from '../features/bank/bank.i18n';
import { debtorsEn } from '../features/debtors/debtors.i18n';
import { foldersEn } from '../features/folders/folders.i18n';
import { folderEn } from '../features/folder/folder.i18n';
import { homeEn } from '../features/home/home.i18n';
import { shellEn } from '../shell/shell.i18n';
import { loginEn } from '../features/login/login.i18n';
import { settingsEn } from '../features/settings/settings.i18n';
import { usersEn } from '../features/users/users.i18n';
import { passwordEn } from '../features/password/password.i18n';
import { paidEn } from '../features/paid/paid.i18n';
import type { Messages } from './messages.fr';

/** English texts: typed on the French ones, a missing text does not compile. */
export const en: Messages = {
  common: commonEn,
  shell: shellEn,
  login: loginEn,
  home: homeEn,
  folder: folderEn,
  folders: foldersEn,
  debtors: debtorsEn,
  bank: bankEn,
  expenses: expensesEn,
  vat: vatEn,
  summaries: summariesEn,
  templates: templatesEn,
  settings: settingsEn,
  users: usersEn,
  paid: paidEn,
  password: passwordEn,
};
