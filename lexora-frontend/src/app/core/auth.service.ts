import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { AuthService as AuthApi, Session, User, UsersService } from '../api/generated';

const STORAGE_KEY = 'lexora.session';
/** Former key holding Basic credentials: removed wherever it is still found. */
const LEGACY_KEY = 'lexora.auth';
/** A token older than this is renewed after the next successful call: activity keeps the session alive. */
export const RENEW_AFTER_MS = 5 * 60 * 1000;

/** What the browser keeps: the token and its times, never the password. */
interface StoredSession {
  token: string;
  expiresAt: string;
  sessionEndsAt: string;
  /** When this token was received (browser clock). */
  receivedAt: number;
}

/**
 * Session of the user. The login gives a token (POST /api/auth/login) that lasts an hour and is renewed while the
 * user works, until eight hours after the login. It lives in sessionStorage: it survives a reload but not the
 * closing of the tab. Logout ends it on the server too.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApi);
  private readonly users = inject(UsersService);
  private readonly router = inject(Router);
  private readonly session = signal<StoredSession | null>(readStored());
  private renewing = false;
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;

  readonly user = signal<User | null>(null);
  readonly loggedIn = computed(() => this.user() !== null);
  /** Value of the Authorization header, null when nobody is logged in. */
  readonly authorization = computed(() => {
    const session = this.session();
    return session ? 'Bearer ' + session.token : null;
  });

  constructor() {
    this.scheduleExpiry();
  }

  /** @param code of the second factor, once the API has asked for it (SECOND_FACTOR_REQUIRED) */
  login(username: string, password: string, code?: string): Observable<User> {
    return this.api.login({ loginInput: { username, password, code } }).pipe(
      tap((session) => this.accept(session)),
      map((session) => session.user),
    );
  }

  /** Changes the user's own password. Their other sessions end; this one goes on with the token of the answer. */
  changePassword(currentPassword: string, newPassword: string): Observable<User> {
    return this.api.changePassword({ changePasswordInput: { currentPassword, newPassword } }).pipe(
      tap((session) => this.accept(session)),
      map((session) => session.user),
    );
  }

  /** True when a session exists or could be restored from the stored token. */
  restore(): Observable<boolean> {
    if (this.user()) {
      return of(true);
    }
    const session = this.session();
    if (!session || Date.parse(session.expiresAt) <= Date.now()) {
      this.forget();
      return of(false);
    }
    return this.users.getCurrentUser().pipe(
      tap((user) => this.user.set(user)),
      map(() => true),
      catchError(() => {
        this.forget();
        return of(false);
      }),
    );
  }

  /** Ends the session on the server (all its tokens are refused) and here, even if the server cannot be reached. */
  logout(): void {
    if (this.session()) {
      // the interceptor adds the token while it is still known
      this.api.logout().subscribe({ error: () => undefined });
    }
    this.forget();
  }

  /**
   * The session ended without a logout (expired, ended elsewhere, password changed): back to the login page,
   * which brings the user back afterwards.
   */
  sessionEnded(expired: boolean): void {
    const back = this.router.url;
    this.forget();
    void this.router.navigate(['/connexion'], {
      queryParams: { retour: back.startsWith('/connexion') ? null : back, fin: expired ? 'session' : null },
    });
  }

  /** Called after each successful API call: renews the token once it is a few minutes old. */
  renewIfDue(): void {
    const session = this.session();
    if (!session || this.renewing || Date.now() - session.receivedAt < RENEW_AFTER_MS) {
      return;
    }
    this.renewing = true;
    this.api.refreshSession().subscribe({
      next: (renewed) => this.accept(renewed),
      error: () => (this.renewing = false),
      complete: () => (this.renewing = false),
    });
  }

  /** Grants are written module:page, e.g. invoicing:debtors_open. */
  hasGrant(grant: string): boolean {
    return this.user()?.grants?.includes(grant) ?? false;
  }

  private accept(session: Session): void {
    const stored: StoredSession = {
      token: session.token,
      expiresAt: session.expiresAt,
      sessionEndsAt: session.sessionEndsAt,
      receivedAt: Date.now(),
    };
    this.session.set(stored);
    this.user.set(session.user);
    write(stored);
    this.scheduleExpiry();
  }

  private forget(): void {
    this.session.set(null);
    this.user.set(null);
    write(null);
    this.scheduleExpiry();
  }

  /** At the token's end without renewal (an hour without activity), the session is over: say so at once. */
  private scheduleExpiry(): void {
    if (this.expiryTimer) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = null;
    }
    const session = this.session();
    if (!session) {
      return;
    }
    // setTimeout holds at most ~24 days; a token lasts at most hours
    const delay = Math.max(0, Date.parse(session.expiresAt) - Date.now());
    this.expiryTimer = setTimeout(() => {
      if (this.session() === session) {
        this.sessionEnded(true);
      }
    }, delay);
  }
}

function readStored(): StoredSession | null {
  try {
    sessionStorage.removeItem(LEGACY_KEY);
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

function write(session: StoredSession | null): void {
  try {
    if (session) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // private window or blocked storage: the session lasts as long as the page
  }
}
