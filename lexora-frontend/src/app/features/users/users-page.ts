import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, forkJoin, map, Observable } from 'rxjs';
import { User, UserSummary, UsersService } from '../../api/generated';
import { AuthService } from '../../core/auth.service';
import { texts } from '../../i18n/i18n';
import { longEnough, PASSWORD_MIN_LENGTH } from '../../shared/password';
import { problemMessage } from '../../shared/problem';
import { displayName, GrantGroup, grantGroups, sameUser, USER_ADMIN } from './users.model';

interface Profile {
  firstName: string;
  lastName: string;
  shortcut: string;
  password: string;
}

interface NewUser extends Profile {
  username: string;
}

const emptyNew = (): NewUser => ({ username: '', password: '', firstName: '', lastName: '', shortcut: '' });

/** "Utilisateurs": accounts, their profile and password, and their rights, saved box by box. */
@Component({
  selector: 'lx-users-page',
  imports: [FormsModule],
  templateUrl: './users-page.html',
  styleUrl: './users-page.css',
})
export class UsersPage {
  private readonly api = inject(UsersService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly tx = texts;
  protected readonly allowed = this.auth.hasGrant(USER_ADMIN);
  protected readonly displayName = displayName;
  protected readonly longEnough = longEnough;
  protected readonly passwordMin = PASSWORD_MIN_LENGTH;

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly users = signal<UserSummary[]>([]);
  private readonly catalog = signal<string[]>([]);
  protected readonly detail = signal<User | null>(null);
  protected readonly creating = signal(false);
  protected readonly busy = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly message = signal<{ text: string; ok: boolean } | null>(null);

  protected profile: Profile = { firstName: '', lastName: '', shortcut: '', password: '' };
  protected draft: NewUser = emptyNew();

  /** Selected user, from the URL (?u=name) so that a reload keeps it. */
  private readonly selected = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((q) => q.get('u'))), { initialValue: null });

  protected readonly me = computed(() => this.auth.user()?.username ?? null);
  protected readonly isMe = computed(() => sameUser(this.detail()?.username, this.me()));
  protected readonly hasSecondFactor = computed(() => this.users().some((u) => u.secondFactor && sameUser(u.username, this.detail()?.username)));
  protected readonly groups = computed<GrantGroup[]>(() => grantGroups(this.catalog(), this.detail()?.grants ?? []));

  constructor() {
    if (this.allowed) {
      void this.load();
    }
  }

  private async load(): Promise<void> {
    try {
      const [users, catalog] = await firstValueFrom(forkJoin([this.api.listUsers(), this.api.listGrantCatalog()]));
      this.users.set(users);
      this.catalog.set(catalog.map((g) => `${g.module}:${g.page}`));
      this.state.set('ready');
      const wanted = this.selected();
      if (wanted && users.some((u) => sameUser(u.username, wanted))) {
        await this.show(wanted);
      }
    } catch {
      this.state.set('error');
    }
  }

  protected isSelected(u: UserSummary): boolean {
    return !this.creating() && sameUser(u.username, this.detail()?.username);
  }

  protected async pick(u: UserSummary): Promise<void> {
    void this.router.navigate([], { queryParams: { u: u.username }, replaceUrl: true });
    this.message.set(null);
    await this.show(u.username!);
  }

  private async show(username: string): Promise<void> {
    this.creating.set(false);
    this.confirmDelete.set(false);
    try {
      this.setDetail(await firstValueFrom(this.api.getUser({ username })));
    } catch (e) {
      this.message.set({ text: problemMessage(e), ok: false });
    }
  }

  private setDetail(user: User): void {
    this.detail.set(user);
    this.profile = { firstName: user.firstName ?? '', lastName: user.lastName ?? '', shortcut: user.shortcut ?? '', password: '' };
    if (sameUser(user.username, this.me())) {
      // own rights changed: the menu and the screens follow at once
      this.auth.user.set(user);
    }
  }

  protected startCreate(): void {
    this.creating.set(true);
    this.detail.set(null);
    this.message.set(null);
    this.draft = emptyNew();
    void this.router.navigate([], { queryParams: { u: null }, replaceUrl: true });
  }

  protected async create(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.message.set(null);
    try {
      const d = this.draft;
      const created = await firstValueFrom(
        this.api.createUser({
          createUserInput: {
            username: d.username.trim(),
            password: d.password,
            shortcut: d.shortcut.trim(),
            firstName: d.firstName.trim() || undefined,
            lastName: d.lastName.trim() || undefined,
          },
        }),
      );
      this.users.set(await firstValueFrom(this.api.listUsers()));
      this.creating.set(false);
      this.setDetail(created);
      void this.router.navigate([], { queryParams: { u: created.username }, replaceUrl: true });
      this.message.set({ text: texts().users.created(created.username ?? ''), ok: true });
    } catch (e) {
      this.message.set({ text: problemMessage(e), ok: false });
    } finally {
      this.busy.set(false);
    }
  }

  protected async saveProfile(): Promise<void> {
    const user = this.detail();
    if (!user || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.message.set(null);
    const p = this.profile;
    const withPassword = p.password.length > 0;
    try {
      const saved = await firstValueFrom(
        this.api.updateUser({
          username: user.username!,
          updateUserInput: {
            firstName: p.firstName.trim(),
            lastName: p.lastName.trim(),
            shortcut: p.shortcut.trim(),
            password: withPassword ? p.password : undefined,
          },
        }),
      );
      this.setDetail(saved);
      this.users.update((list) => list.map((u) => (sameUser(u.username, saved.username) ? { ...u, ...saved, outdatedPassword: u.outdatedPassword && !withPassword } : u)));
      this.message.set({ text: withPassword ? texts().users.passwordChanged : texts().users.saved, ok: true });
    } catch (e) {
      this.message.set({ text: problemMessage(e), ok: false });
    } finally {
      this.busy.set(false);
    }
  }

  /** The box of the user's own user administration cannot be unticked. */
  protected locked(grant: string): boolean {
    return this.isMe() && grant === USER_ADMIN;
  }

  protected async toggle(grant: string, on: boolean): Promise<void> {
    const user = this.detail();
    if (!user || this.busy()) {
      return;
    }
    const [module, page] = grant.split(':');
    await this.change(() =>
      on
        ? this.api.grant({ username: user.username!, module, page })
        : this.api.revoke({ username: user.username!, module, page }),
    );
  }

  protected async all(on: boolean): Promise<void> {
    const user = this.detail();
    if (!user) {
      return;
    }
    await this.change(() => (on ? this.api.grantAll({ username: user.username! }) : this.api.revokeAll({ username: user.username! })));
  }

  private async change(call: () => Observable<User>): Promise<void> {
    this.busy.set(true);
    this.message.set(null);
    try {
      this.setDetail(await firstValueFrom(call()));
    } catch (e) {
      this.message.set({ text: problemMessage(e), ok: false });
      // the boxes show again what the API holds
      const user = this.detail();
      if (user) {
        this.detail.set({ ...user });
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async resetSecondFactor(): Promise<void> {
    const user = this.detail();
    if (!user || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.message.set(null);
    try {
      await firstValueFrom(this.api.resetSecondFactor({ username: user.username! }));
      this.users.update((list) => list.map((u) => (sameUser(u.username, user.username) ? { ...u, secondFactor: false } : u)));
      this.message.set({ text: texts().users.factorResetDone(displayName(user)), ok: true });
    } catch (e) {
      this.message.set({ text: problemMessage(e), ok: false });
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const user = this.detail();
    if (!user || this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.deleteUser({ username: user.username! }));
      this.users.update((list) => list.filter((u) => !sameUser(u.username, user.username)));
      this.detail.set(null);
      this.confirmDelete.set(false);
      void this.router.navigate([], { queryParams: { u: null }, replaceUrl: true });
      this.message.set({ text: texts().users.deleted(displayName(user)), ok: true });
    } catch (e) {
      this.message.set({ text: problemMessage(e), ok: false });
    } finally {
      this.busy.set(false);
    }
  }
}
