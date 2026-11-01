import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, tap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * Adds the token to the API calls and renews it after a successful one when it is a few minutes old, so that
 * activity keeps the session alive. A 401 during a session (expired, ended, password changed, user removed) ends it
 * and returns to the login page. X-Requested-With keeps the browser from showing its own login popup.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }
  const auth = inject(AuthService);
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  const authorization = auth.authorization();
  if (authorization) {
    headers['Authorization'] = authorization;
  }
  const sessionCall = req.url.startsWith('/api/auth/');
  return next(req.clone({ setHeaders: headers })).pipe(
    tap((event) => {
      if (event instanceof HttpResponse && !sessionCall) {
        auth.renewIfDue();
      }
    }),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && auth.loggedIn() && !req.url.startsWith('/api/auth/logout')) {
        auth.sessionEnded(error.error?.code === 'SESSION_ENDED');
      }
      return throwError(() => error);
    }),
  );
};
