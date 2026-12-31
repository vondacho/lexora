import { Component, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService as AuthApi, SecondFactorSetup, SecondFactorStatus } from '../../api/generated';
import { texts } from '../../i18n/i18n';
import { problemMessage } from '../../shared/problem';

/** "Double authentification": every user sets up, or turns off, the codes of an authenticator application. */
@Component({
  selector: 'lx-second-factor',
  imports: [FormsModule],
  templateUrl: './second-factor.html',
  styleUrls: ['./password-page.css', './second-factor.css'],
})
export class SecondFactor {
  private readonly api = inject(AuthApi);

  protected readonly tx = texts;
  protected readonly status = signal<SecondFactorStatus | null>(null);
  protected readonly setup = signal<SecondFactorSetup | null>(null);
  /** The recovery codes, shown once after the activation. */
  protected readonly codes = signal<string[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly message = signal<{ text: string; ok: boolean } | null>(null);

  /** Shown only once: brought into view, whatever the height of the window. */
  private readonly codesList = viewChild<ElementRef<HTMLElement>>('codesList');

  protected password = '';
  protected code = '';

  constructor() {
    effect(() => this.codesList()?.nativeElement.scrollIntoView({ block: 'center' }));
    void this.run(() => this.load());
  }

  private async load(): Promise<void> {
    this.status.set(await firstValueFrom(this.api.getSecondFactor()));
  }

  protected prepare(): Promise<void> {
    return this.run(async () => {
      this.setup.set(await firstValueFrom(this.api.prepareSecondFactor({ currentPasswordInput: { currentPassword: this.password } })));
      this.password = '';
    });
  }

  protected enable(): Promise<void> {
    return this.run(async () => {
      const recovery = await firstValueFrom(this.api.enableSecondFactor({ secondFactorCodeInput: { code: this.code.trim() } }));
      this.codes.set(recovery.codes);
      this.setup.set(null);
      this.code = '';
      await this.load();
    });
  }

  protected disable(): Promise<void> {
    return this.run(async () => {
      await firstValueFrom(
        this.api.disableSecondFactor({ disableSecondFactorInput: { currentPassword: this.password, code: this.code.trim() } }),
      );
      this.password = this.code = '';
      this.message.set({ text: texts().password.factor.disabled, ok: true });
      await this.load();
    });
  }

  protected cancel(): void {
    this.setup.set(null);
    this.code = '';
    this.message.set(null);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.message.set(null);
    try {
      await action();
    } catch (e) {
      this.message.set({ text: problemMessage(e), ok: false });
    } finally {
      this.busy.set(false);
    }
  }
}
