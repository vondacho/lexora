import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { texts } from '../../i18n/i18n';
import { longEnough, PASSWORD_MIN_LENGTH } from '../../shared/password';
import { problemMessage } from '../../shared/problem';
import { SecondFactor } from './second-factor';

/** "Mot de passe": every user changes their own, giving the current one. */
@Component({
  selector: 'lx-password-page',
  imports: [FormsModule, SecondFactor],
  templateUrl: './password-page.html',
  styleUrl: './password-page.css',
})
export class PasswordPage {
  private readonly auth = inject(AuthService);

  protected readonly tx = texts;
  protected readonly user = this.auth.user;
  protected readonly min = PASSWORD_MIN_LENGTH;
  protected readonly busy = signal(false);
  protected readonly message = signal<{ text: string; ok: boolean } | null>(null);

  protected current = '';
  protected next = '';
  protected repeat = '';

  protected complete(): boolean {
    return !!this.current && longEnough(this.next) && !!this.repeat;
  }

  protected async submit(): Promise<void> {
    if (this.busy() || !this.complete()) {
      return;
    }
    if (this.next !== this.repeat) {
      this.message.set({ text: texts().password.different, ok: false });
      return;
    }
    this.busy.set(true);
    this.message.set(null);
    try {
      await firstValueFrom(this.auth.changePassword(this.current, this.next));
      this.current = this.next = this.repeat = '';
      this.message.set({ text: texts().password.changed, ok: true });
    } catch (e) {
      this.message.set({ text: problemMessage(e), ok: false });
    } finally {
      this.busy.set(false);
    }
  }
}
