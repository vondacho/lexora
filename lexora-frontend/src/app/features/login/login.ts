import { Component, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { texts } from '../../i18n/i18n';
import { LangToggle } from '../../i18n/lang-toggle';
import { BrandMark } from '../../core/brand-mark';
import { problemMessage } from '../../shared/problem';

@Component({
  selector: 'lx-login',
  imports: [FormsModule, LangToggle, BrandMark],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Page to return to after logging in (query parameter "retour"). */
  readonly retour = input<string>();
  /** "session" when the previous session ended (query parameter "fin"). */
  readonly fin = input<string>();

  protected username = '';
  protected password = '';
  protected code = '';
  /** The password is right and the user has a second factor: its code is asked. */
  protected readonly codeAsked = signal(false);
  private readonly codeField = viewChild<ElementRef<HTMLInputElement>>('codeField');
  protected readonly busy = signal(false);
  protected readonly t = texts;
  /** Why the login failed, in the current language. */
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => this.codeField()?.nativeElement.focus());
  }

  /** Another name or password: the code is asked again only if they are right. */
  protected credentialsChanged(): void {
    this.codeAsked.set(false);
    this.code = '';
  }

  protected submit(): void {
    if (!this.username || !this.password || this.busy() || (this.codeAsked() && !this.code.trim())) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.auth.login(this.username.trim(), this.password, this.codeAsked() ? this.code.trim() : undefined).subscribe({
      next: () => {
        const target = this.retour();
        // only paths of this application, never another site
        void this.router.navigateByUrl(target?.startsWith('/') && !target.startsWith('//') ? target : '/a-traiter');
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.code = '';
        const problem = e instanceof HttpErrorResponse ? e.error?.code : null;
        if (problem === 'SECOND_FACTOR_REQUIRED') {
          this.codeAsked.set(true);
          return;
        }
        if (problem === 'SECOND_FACTOR_WRONG') {
          this.error.set(problemMessage(e));
          return;
        }
        this.codeAsked.set(false);
        this.password = '';
        this.error.set(
          e instanceof HttpErrorResponse && e.status === 401
            ? texts().login.badCredentials
            : e instanceof HttpErrorResponse && e.status === 429
              ? problemMessage(e)
              : texts().common.serverDown,
        );
      },
    });
  }
}
