import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';


export const routes: Routes = [
  {
    path: 'connexion',
    data: { titleKey: 'login' },
    loadComponent: () => import('./features/login/login').then((m) => m.Login),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'a-traiter' },
      {
        path: 'a-traiter',
        data: { titleKey: 'todo' },
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      {
        path: 'dossiers/:id/comptes',
        data: { titleKey: 'accounts' },
        loadComponent: () => import('./features/expenses/expenses-page').then((m) => m.ExpensesPage),
      },
      {
        path: 'dossiers/:id',
        data: { titleKey: 'folder' },
        loadComponent: () => import('./features/folder/folder-page').then((m) => m.FolderPage),
      },
      {
        path: 'dossiers',
        pathMatch: 'full',
        data: { titleKey: 'folders' },
        loadComponent: () => import('./features/folders/folders-page').then((m) => m.FoldersPage),
      },
      {
        path: 'debiteurs/payes',
        data: { titleKey: 'paid' },
        loadComponent: () => import('./features/paid/paid-page').then((m) => m.PaidPage),
      },
      {
        path: 'debiteurs',
        data: { titleKey: 'debtors' },
        loadComponent: () => import('./features/debtors/debtors-page').then((m) => m.DebtorsPage),
      },
      {
        path: 'encaissements',
        data: { titleKey: 'bank' },
        loadComponent: () => import('./features/bank/bank-page').then((m) => m.BankPage),
      },
      {
        path: 'depenses',
        data: { titleKey: 'expenses' },
        loadComponent: () => import('./features/expenses/expenses-page').then((m) => m.ExpensesPage),
      },
      {
        path: 'tva',
        data: { titleKey: 'vat' },
        loadComponent: () => import('./features/vat/vat-page').then((m) => m.VatPage),
      },
      {
        path: 'syntheses',
        data: { titleKey: 'summaries' },
        loadComponent: () => import('./features/summaries/summaries-page').then((m) => m.SummariesPage),
      },
      {
        path: 'modeles',
        data: { titleKey: 'templates' },
        loadComponent: () => import('./features/templates/templates-page').then((m) => m.TemplatesPage),
      },
      {
        path: 'parametres',
        data: { titleKey: 'settings' },
        loadComponent: () => import('./features/settings/settings-page').then((m) => m.SettingsPage),
      },
      {
        path: 'utilisateurs',
        data: { titleKey: 'users' },
        loadComponent: () => import('./features/users/users-page').then((m) => m.UsersPage),
      },
      {
        path: 'mot-de-passe',
        data: { titleKey: 'password' },
        loadComponent: () => import('./features/password/password-page').then((m) => m.PasswordPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
