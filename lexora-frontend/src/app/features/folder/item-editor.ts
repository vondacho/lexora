import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, Observable } from 'rxjs';
import { AdvanceRequest, AdvanceRequestsService, Customer, HonorariesService, Honorary, Invoice, InvoicesService } from '../../api/generated';
import { texts } from '../../i18n/i18n';
import { ChfPipe } from '../../shared/format';
import { fromCents, todayIso, toCents } from '../../shared/money';
import { problemMessage } from '../../shared/problem';
import { firstSharePercent, invoiceTotals, sessionCents } from './edit.model';
import { ENTRY_TYPES, EntryType, rateOf, typeNamedBy } from './entry-type';
import { FolderStore } from './folder-store';
import { distribute, toShares } from './shares';
import { customerName, FolderData, invoiceRef, requestRef, TimelineItem } from './timeline.model';

interface ExpenseLine {
  description: string;
  amount: number;
}

/**
 * "Modifier": a session not yet invoiced, an invoice (date, delay, discount, VAT, split) or an advance request
 * (date, amount, split), with the settlement ("solder") of the documents.
 */
@Component({
  selector: 'lx-item-editor',
  imports: [FormsModule, ChfPipe],
  template: `
    <section class="card composer" aria-labelledby="edit-title">
      <div class="composer-head">
        <h2 id="edit-title">{{ title() }}</h2>
        <button type="button" class="btn btn-small" (click)="closed.emit()">{{ tx().common.cancel }}</button>
      </div>

      @switch (kind()) {
        @case ('honorary') {
          <form class="form" (ngSubmit)="saveSession()">
            <div class="terms">
              <div class="field">
                <label for="ed-date">{{ tx().folder.compose.date }}</label>
                <input id="ed-date" name="date" type="date" class="input" required [(ngModel)]="date" />
              </div>
              <div class="field">
                <label for="ed-minutes">{{ tx().folder.edit.minutes }}</label>
                <input id="ed-minutes" name="minutes" type="number" min="0" step="5" class="input" [ngModel]="minutes()" (ngModelChange)="minutes.set(+$event || 0)" />
              </div>
            </div>
            <div class="field">
              <label for="ed-type">{{ tx().folder.quick.type }}</label>
              <select id="ed-type" name="type" class="input" [ngModel]="type()" (ngModelChange)="onType($event)">
                @for (t of types; track t) {
                  <option [value]="t">{{ tx().folder.entryTypes[t] }} · {{ rateOf(t) | chf }}/h</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="ed-wording">{{ tx().folder.edit.wording }}</label>
              <input id="ed-wording" name="wording" class="input" maxlength="1024" list="ed-wordings" [ngModel]="wording" (ngModelChange)="onWording($event)" />
              <datalist id="ed-wordings">
                @for (w of store.wordings(); track w.id) {
                  <option [value]="w.text"></option>
                }
              </datalist>
            </div>
            <div class="field">
              <label for="ed-rate">{{ tx().folder.edit.hourlyRate }}</label>
              <input id="ed-rate" name="rate" type="number" min="0" step="5" class="input" [ngModel]="rate()" (ngModelChange)="rate.set(+$event || 0)" />
            </div>
            <fieldset class="expenses">
              <legend class="label">{{ tx().folder.edit.expenses }}</legend>
              @for (e of expenses(); track $index; let i = $index) {
                <div class="expense">
                  <input class="input" [name]="'exp-d-' + i" maxlength="50" [attr.aria-label]="tx().folder.edit.expense + ' ' + (i + 1)" [(ngModel)]="e.description" />
                  <input class="input amount" [name]="'exp-a-' + i" type="number" min="0" step="0.05" [attr.aria-label]="tx().folder.edit.expenseAmount + ' ' + (i + 1)" [ngModel]="e.amount" (ngModelChange)="setExpense(i, +$event || 0)" />
                  <button type="button" class="btn btn-small" (click)="removeExpense(i)" [attr.aria-label]="tx().folder.edit.removeExpense">×</button>
                </div>
              }
              @if (expenses().length < 4) {
                <button type="button" class="btn btn-small add" (click)="addExpense()">{{ tx().folder.edit.addExpense }}</button>
              }
            </fieldset>
            <p class="note">{{ tx().folder.edit.sessionAmount(sessionAmount() | chf) }}</p>
            @if (error(); as message) {
              <p class="problem" role="alert">{{ message }}</p>
            }
            <button type="submit" class="btn btn-primary wide" [disabled]="busy() || !date">{{ busy() ? tx().common.saving : tx().folder.edit.save }}</button>
          </form>
        }

        @case ('invoice') {
          @if (invoice(); as inv) {
            <form class="form" (ngSubmit)="saveInvoice(inv)">
              <div class="terms">
                <div class="field">
                  <label for="ed-date">{{ tx().folder.compose.date }}</label>
                  <input id="ed-date" name="date" type="date" class="input" required [(ngModel)]="date" />
                </div>
                <div class="field">
                  <label for="ed-delay">{{ tx().folder.compose.delay }}</label>
                  <input id="ed-delay" name="delay" type="number" min="0" max="127" class="input" [(ngModel)]="delay" />
                </div>
              </div>
              <div class="terms">
                <div class="field">
                  <label for="ed-discount">{{ tx().folder.edit.discount }}</label>
                  <input id="ed-discount" name="discount" type="number" min="0" step="0.05" class="input" [ngModel]="discount()" (ngModelChange)="discount.set(+$event || 0)" />
                </div>
                <div class="field">
                  <label for="ed-vat">{{ tx().folder.invoice.vatRate }}</label>
                  <input id="ed-vat" name="vat" type="number" min="0" max="100" step="0.1" class="input" [ngModel]="taxRate()" (ngModelChange)="taxRate.set(+$event || 0)" />
                </div>
              </div>
              <table class="lines">
                <tr><td>{{ tx().folder.edit.honoraries }}</td><td class="mono">{{ inv.honorariesSum | chf }}</td></tr>
                @if (totals().discountCents > 0) {
                  <tr><td>{{ tx().folder.edit.discount }}</td><td class="mono">− {{ totals().discountCents / 100 | chf }}</td></tr>
                }
                <tr><td>{{ tx().folder.edit.vat(taxRate()) }}</td><td class="mono">{{ totals().taxCents / 100 | chf }}</td></tr>
                @if ((inv.advancedSum ?? 0) > 0) {
                  <tr><td>{{ tx().folder.edit.advances }}</td><td class="mono">− {{ inv.advancedSum | chf }}</td></tr>
                }
                <tr class="total"><td>{{ tx().folder.edit.newTotal }}</td><td class="mono">{{ totals().netCents / 100 | chf }}</td></tr>
              </table>
              @if (shareCustomers().length === 2) {
                <div class="split">
                  <label for="ed-split">{{ tx().folder.invoice.split }}</label>
                  <input id="ed-split" name="split" type="range" min="0" max="100" step="5" [ngModel]="split()" (ngModelChange)="split.set(+$event)" />
                </div>
              }
              <div class="shares" [attr.aria-label]="tx().folder.edit.shares">
                @for (s of shares(); track s.customer.id) {
                  <div class="share">
                    <span class="muted">{{ name(s.customer) }}{{ s.customer.billing ? tx().folder.compose.paysAll : '' }}</span>
                    <span class="mono">{{ s.cents / 100 | chf }}</span>
                  </div>
                }
              </div>
              @if ((inv.paidSum ?? 0) > 0) {
                <p class="note muted">{{ tx().folder.edit.paymentsKept(inv.paidSum | chf) }}</p>
              }
              <div class="field">
                <label for="ed-comment">{{ tx().folder.edit.comment }}</label>
                <input id="ed-comment" name="comment" class="input" [(ngModel)]="comment" />
              </div>
              @if (error(); as message) {
                <p class="problem" role="alert">{{ message }}</p>
              }
              <button type="submit" class="btn btn-primary wide" [disabled]="busy() || !date">{{ busy() ? tx().common.saving : tx().folder.edit.save }}</button>
            </form>
          }
        }

        @case ('request') {
          @if (request(); as req) {
            <form class="form" (ngSubmit)="saveRequest(req)">
              <div class="field">
                <label for="ed-amount">{{ tx().folder.edit.amount }}</label>
                <input id="ed-amount" name="amount" type="number" min="0" step="50" class="input" [ngModel]="amount()" (ngModelChange)="amount.set(+$event || 0)" />
              </div>
              <div class="terms">
                <div class="field">
                  <label for="ed-date">{{ tx().folder.compose.date }}</label>
                  <input id="ed-date" name="date" type="date" class="input" required [(ngModel)]="date" />
                </div>
                <div class="field">
                  <label for="ed-delay">{{ tx().folder.compose.delay }}</label>
                  <input id="ed-delay" name="delay" type="number" min="0" max="127" class="input" [(ngModel)]="delay" />
                </div>
              </div>
              <div class="field">
                <label for="ed-meeting">{{ tx().folder.edit.meetingDate }}</label>
                <input id="ed-meeting" name="meeting" type="date" class="input" [(ngModel)]="meetingDate" />
              </div>
              @if (shareCustomers().length === 2) {
                <div class="split">
                  <label for="ed-split">{{ tx().folder.invoice.split }}</label>
                  <input id="ed-split" name="split" type="range" min="0" max="100" step="5" [ngModel]="split()" (ngModelChange)="split.set(+$event)" />
                </div>
              }
              <div class="shares" [attr.aria-label]="tx().folder.edit.shares">
                @for (s of shares(); track s.customer.id) {
                  <div class="share">
                    <span class="muted">{{ name(s.customer) }}{{ s.customer.billing ? tx().folder.compose.paysAll : '' }}</span>
                    <span class="mono">{{ s.cents / 100 | chf }}</span>
                  </div>
                }
              </div>
              @if ((req.paidSum ?? 0) > 0) {
                <p class="note muted">{{ tx().folder.edit.paymentsKept(req.paidSum | chf) }}</p>
              }
              <div class="field">
                <label for="ed-comment">{{ tx().folder.edit.comment }}</label>
                <input id="ed-comment" name="comment" class="input" [(ngModel)]="comment" />
              </div>
              @if (error(); as message) {
                <p class="problem" role="alert">{{ message }}</p>
              }
              <button type="submit" class="btn btn-primary wide" [disabled]="busy() || !date || amount() <= 0">{{ busy() ? tx().common.saving : tx().folder.edit.save }}</button>
            </form>
          }
        }
      }

      @if (settleable(); as doc) {
        <form class="form settle" (ngSubmit)="settle()">
          <span class="label">{{ tx().folder.edit.settle.title }}</span>
          <p class="note muted">{{ tx().folder.edit.settle.help }}</p>
          <div class="field">
            <label for="ed-settle">{{ tx().folder.edit.settle.date }}</label>
            <input id="ed-settle" name="settleDate" type="date" class="input" required [(ngModel)]="settleDate" />
          </div>
          <button type="submit" class="btn" [disabled]="busy() || !settleDate">{{ tx().folder.edit.settle.button(doc.remainingSum | chf) }}</button>
        </form>
      }
    </section>
  `,
  styleUrl: './composer.css',
  styles: `
    .form { display: flex; flex-direction: column; gap: 12px; }
    .expenses { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; border: 0; }
    .expense { display: grid; grid-template-columns: minmax(0, 1fr) 96px auto; gap: 6px; }
    .add { align-self: flex-start; }
    .settle { padding-top: 12px; border-top: 1px solid var(--border); }
  `,
})
export class ItemEditor {
  private readonly honoraries = inject(HonorariesService);
  private readonly invoices = inject(InvoicesService);
  private readonly requests = inject(AdvanceRequestsService);
  protected readonly store = inject(FolderStore);

  readonly data = input.required<FolderData>();
  readonly item = input.required<TimelineItem>();
  /** Saved: reload, select this key, show this notice. */
  readonly saved = output<{ key: string; notice: string }>();
  readonly closed = output<void>();

  protected readonly tx = texts;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  // session
  protected wording = '';
  protected readonly types = ENTRY_TYPES;
  protected readonly type = signal<EntryType>('other');
  protected readonly minutes = signal(0);
  protected readonly rate = signal(0);
  protected readonly expenses = signal<ExpenseLine[]>([]);
  protected readonly sessionAmount = computed(() => fromCents(sessionCents(this.minutes(), this.rate(), this.expenses())));

  // documents
  protected date = '';
  protected delay = 0;
  protected comment = '';
  protected meetingDate = '';
  protected settleDate = todayIso();
  protected readonly discount = signal(0);
  protected readonly taxRate = signal(0);
  protected readonly amount = signal(0);
  protected readonly split = signal(50);

  protected readonly kind = computed(() => {
    const kind = this.item().ref.kind;
    return kind === 'honorary' || kind === 'invoice' || kind === 'request' ? kind : null;
  });
  protected readonly honorary = computed<Honorary | null>(() => {
    const ref = this.item().ref;
    return ref.kind === 'honorary' ? this.data().honoraries.find((h) => h.id === ref.id) ?? null : null;
  });
  protected readonly invoice = computed<Invoice | null>(() => {
    const ref = this.item().ref;
    return ref.kind === 'invoice' ? this.data().invoices.find((i) => i.id === ref.id) ?? null : null;
  });
  protected readonly request = computed<AdvanceRequest | null>(() => {
    const ref = this.item().ref;
    return ref.kind === 'request' ? this.data().requests.find((r) => r.id === ref.id) ?? null : null;
  });
  protected readonly settleable = computed(() => {
    const doc = this.invoice() ?? this.request();
    return doc && !doc.paid ? doc : null;
  });

  protected readonly title = computed(() => {
    const t = texts().folder.edit;
    const ref = this.item().ref;
    return ref.kind === 'invoice' ? t.invoice(invoiceRef(ref.id)) : ref.kind === 'request' ? t.request(requestRef(ref.id)) : t.session;
  });

  /** The clients of the document's shares, in their order; the folder's clients for a document without shares. */
  protected readonly shareCustomers = computed<Customer[]>(() => {
    const doc = this.invoice() ?? this.request();
    const byId = new Map(this.data().customers.map((c) => [c.id, c]));
    const fromShares = (doc?.shares ?? []).map((s) => byId.get(s.customerId!)).filter((c): c is Customer => !!c);
    return fromShares.length ? fromShares : this.data().customers;
  });
  protected readonly totals = computed(() => {
    const inv = this.invoice();
    return invoiceTotals(inv?.honorariesSum, this.discount(), this.taxRate(), inv?.advancedSum);
  });
  protected readonly shares = computed(() => {
    const customers = this.shareCustomers();
    const total = this.invoice() ? this.totals().netCents : toCents(this.amount());
    return distribute(total, customers, customers.length === 2 ? [this.split(), 100 - this.split()] : undefined);
  });

  constructor() {
    toObservable(this.item).subscribe(() => this.fill());
  }

  protected name(c: Customer): string {
    return customerName(c);
  }

  private fill(): void {
    this.error.set(null);
    this.settleDate = todayIso();
    const h = this.honorary();
    if (h) {
      this.date = h.date ?? '';
      this.wording = h.description ?? '';
      this.type.set(typeNamedBy(this.wording) ?? 'other');
      this.minutes.set(h.minutes ?? 0);
      this.rate.set(h.hourlyRate ?? 0);
      this.expenses.set((h.expenses ?? []).map((e) => ({ description: e.description ?? '', amount: e.amount ?? 0 })));
    }
    const doc = this.invoice() ?? this.request();
    if (doc) {
      this.date = doc.date ?? '';
      this.delay = doc.delayDays ?? 0;
      this.comment = doc.comment ?? '';
      this.split.set(firstSharePercent(doc.shares));
    }
    const inv = this.invoice();
    if (inv) {
      this.discount.set(inv.discount ?? 0);
      this.taxRate.set(inv.taxRatePercent ?? 0);
    }
    const req = this.request();
    if (req) {
      this.amount.set(req.amount ?? 0);
      this.meetingDate = req.meetingDate ?? '';
    }
  }

  protected rateOf(type: EntryType): number {
    return rateOf(type, this.store.settings());
  }

  protected onType(type: EntryType): void {
    this.type.set(type);
    this.rate.set(this.rateOf(type));
  }

  /** A wording that names another type brings its rate, unless the entry has a rate of its own. */
  protected onWording(text: string): void {
    this.wording = text;
    const named = typeNamedBy(text);
    if (named && named !== this.type()) {
      if (this.rate() === this.rateOf(this.type())) {
        this.rate.set(this.rateOf(named));
      }
      this.type.set(named);
    }
  }

  protected addExpense(): void {
    this.expenses.update((list) => [...list, { description: '', amount: 0 }]);
  }

  protected removeExpense(index: number): void {
    this.expenses.update((list) => list.filter((_, i) => i !== index));
  }

  protected setExpense(index: number, amount: number): void {
    this.expenses.update((list) => list.map((e, i) => (i === index ? { ...e, amount } : e)));
  }

  protected saveSession(): Promise<void> {
    const h = this.honorary()!;
    return this.run(
      () =>
        this.honoraries.reviseHonorary({
          id: h.id,
          honoraryInput: {
            date: this.date,
            description: this.wording.trim() || undefined,
            minutes: this.minutes(),
            hourlyRate: this.rate(),
            expenses: this.expenses()
              .filter((e) => e.amount > 0 || e.description.trim())
              .map((e) => ({ amount: e.amount, description: e.description.trim() || undefined })),
          },
        }),
      'h' + h.id,
      texts().folder.edit.saved,
    );
  }

  protected saveInvoice(inv: Invoice): Promise<void> {
    return this.run(
      () =>
        this.invoices.reviseInvoice({
          id: inv.id,
          invoiceTermsInput: {
            date: this.date,
            delayDays: this.delay,
            discount: fromCents(this.totals().discountCents),
            discountRatePercent: inv.discountRatePercent,
            taxRatePercent: this.taxRate(),
            shares: toShares(this.shares()),
            comment: this.comment.trim() || undefined,
          },
        }),
      'f' + inv.id,
      texts().folder.edit.saved,
    );
  }

  protected saveRequest(req: AdvanceRequest): Promise<void> {
    return this.run(
      () =>
        this.requests.reviseAdvanceRequest({
          id: req.id,
          advanceRequestTermsInput: {
            date: this.date,
            meetingDate: this.meetingDate || undefined,
            delayDays: this.delay,
            amount: this.amount(),
            shares: toShares(this.shares()),
            comment: this.comment.trim() || undefined,
          },
        }),
      'p' + req.id,
      texts().folder.edit.saved,
    );
  }

  protected settle(): Promise<void> {
    const inv = this.invoice();
    const req = this.request();
    const dateInput = { date: this.settleDate };
    return inv
      ? this.run(() => this.invoices.settleInvoice({ id: inv.id, dateInput }), 'f' + inv.id, texts().folder.edit.settle.done)
      : this.run(() => this.requests.settleAdvanceRequest({ id: req!.id, dateInput }), 'p' + req!.id, texts().folder.edit.settle.done);
  }

  private async run(call: () => Observable<unknown>, key: string, notice: string): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(call());
      this.saved.emit({ key, notice });
    } catch (e: unknown) {
      this.error.set(problemMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
