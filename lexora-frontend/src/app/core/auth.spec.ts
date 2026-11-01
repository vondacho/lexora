import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { provideApi } from '../api/generated';
import { authInterceptor } from './auth.interceptor';
import { AuthService, RENEW_AFTER_MS } from './auth.service';

const inAnHour = () => new Date(Date.now() + 3600_000).toISOString();
const session = (token: string, user = { username: 'demo', grants: ['invoicing:debtors_open'] }) => ({
  token,
  expiresAt: inAnHour(),
  sessionEndsAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
  user,
});

describe('AuthService and authInterceptor', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideApi({ basePath: '' }),
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  }

  beforeEach(() => {
    sessionStorage.clear();
    setUp();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function logIn(): void {
    auth.login('demo', 'demo').subscribe();
    http.expectOne('/api/auth/login').flush(session('token-1'));
  }

  it('logs in with the password once and keeps only the token', () => {
    let name = '';
    auth.login('demo', 'secret-pw').subscribe((user) => (name = user.username ?? ''));
    const req = http.expectOne('/api/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ username: 'demo', password: 'secret-pw' });
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(session('token-1'));

    expect(name).toBe('demo');
    expect(auth.hasGrant('invoicing:debtors_open')).toBe(true);
    expect(auth.authorization()).toBe('Bearer token-1');
    const stored = sessionStorage.getItem('lexora.session') ?? '';
    expect(stored).toContain('token-1');
    expect(stored).not.toContain('secret-pw');
  });

  it('sends the token with each API call, and nothing to other requests', () => {
    logIn();
    TestBed.inject(HttpClient).get('/api/folders').subscribe();
    const req = http.expectOne('/api/folders');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
    expect(req.request.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    req.flush([]);
    TestBed.inject(HttpClient).get('/assets/x.json').subscribe();
    const other = http.expectOne('/assets/x.json');
    expect(other.request.headers.has('Authorization')).toBe(false);
    other.flush({});
  });

  it('renews an older token after a successful call, one renewal at a time', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    logIn();
    TestBed.inject(HttpClient).get('/api/folders').subscribe();
    http.expectOne('/api/folders').flush([]);
    http.expectNone('/api/auth/refresh');

    vi.setSystemTime(Date.now() + RENEW_AFTER_MS + 1000);
    const client = TestBed.inject(HttpClient);
    client.get('/api/folders').subscribe();
    client.get('/api/debtors/overview').subscribe();
    http.expectOne('/api/folders').flush([]);
    http.expectOne('/api/debtors/overview').flush({});
    const renewals = http.match('/api/auth/refresh');
    expect(renewals).toHaveLength(1);
    renewals[0].flush(session('token-2'));
    expect(auth.authorization()).toBe('Bearer token-2');
  });

  it('ends the session on a 401 and says why on the login page', () => {
    logIn();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(HttpClient).get('/api/debtors/overview').subscribe({ error: () => undefined });
    http.expectOne('/api/debtors/overview').flush({ code: 'SESSION_ENDED' }, { status: 401, statusText: 'Unauthorized' });

    expect(auth.loggedIn()).toBe(false);
    expect(sessionStorage.getItem('lexora.session')).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/connexion'], { queryParams: { retour: '/', fin: 'session' } });
  });

  it('ends the session by itself when the token runs out', () => {
    vi.useFakeTimers();
    logIn();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.advanceTimersByTime(3600_000 + 10);
    expect(auth.loggedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/connexion'], { queryParams: { retour: '/', fin: 'session' } });
  });

  it('logs out on the server with the token, then forgets it', () => {
    logIn();
    auth.logout();
    const req = http.expectOne('/api/auth/logout');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(auth.loggedIn()).toBe(false);
    expect(auth.authorization()).toBeNull();
  });

  it('restores the session from the stored token after a reload, and drops the old Basic credentials', () => {
    logIn();
    sessionStorage.setItem('lexora.auth', 'ZGVtbzpkZW1v');
    TestBed.resetTestingModule();
    setUp();
    expect(sessionStorage.getItem('lexora.auth')).toBeNull();
    let ok = false;
    auth.restore().subscribe((value) => (ok = value));
    const req = http.expectOne('/api/me');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
    req.flush({ username: 'demo' });
    expect(ok).toBe(true);
  });

  it('does not restore an expired token', () => {
    sessionStorage.setItem('lexora.session', JSON.stringify({ token: 'old', expiresAt: new Date(Date.now() - 1000).toISOString(), sessionEndsAt: '', receivedAt: 0 }));
    TestBed.resetTestingModule();
    setUp();
    let ok = true;
    auth.restore().subscribe((value) => (ok = value));
    expect(ok).toBe(false);
    expect(sessionStorage.getItem('lexora.session')).toBeNull();
  });
});
