import { ApplicationConfig, inject, LOCALE_ID, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeFrCh from '@angular/common/locales/fr-CH';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, TitleStrategy, withComponentInputBinding, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';
import { provideApi } from './api/generated';
import { authInterceptor } from './core/auth.interceptor';
import { TranslatedTitleStrategy } from './i18n/title-strategy';
import { BrandStore } from './core/brand';
import { reloadOnStaleBuild } from './core/stale-build';

registerLocaleData(localeFrCh);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // a tab opened before a new version reloads once instead of showing an empty screen
    provideRouter(routes, withComponentInputBinding(), withNavigationErrorHandler((error) => reloadOnStaleBuild(error))),
    provideHttpClient(withInterceptors([authInterceptor])),
    // the contract's paths start with /api: same origin, proxied to the backend by `ng serve`
    provideApi({ basePath: '' }),
    { provide: LOCALE_ID, useValue: 'fr-CH' },
    { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
    // name, colours and logo of the installation, before the first page
    provideAppInitializer(() => inject(BrandStore).load()),
  ],
};
