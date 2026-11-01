import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, map, Observable, of, switchMap } from 'rxjs';
import { Ticket, TicketsService } from '../../api/generated';
import { AuthService } from '../../core/auth.service';
import { texts } from '../../i18n/i18n';
import { problemMessage } from '../../shared/problem';
import { loadable, Loadable } from '../home/home.model';
import { formatChf, formatDate } from '../../shared/format';
import { customerName, FolderData, invoiceRef, requestRef } from './timeline.model';

/** A payment or an advance received with a slip. */
export interface SlipUse {
  /** Its element in the timeline: fp<payment id> or a<advance id>. */
  key: string;
  date?: string;
  amount?: number;
  /** F-12 or P-7, null for a spontaneous advance. */
  document: string | null;
}

/** What was received with the slip: payments of invoices and advances, oldest first. */
export function slipUses(data: FolderData, ticketId: number): SlipUse[] {
  const payments = data.invoices.flatMap((inv) =>
    (inv.payments ?? []).filter((p) => p.ticketId === ticketId).map((p) => ({ key: 'fp' + p.id, date: p.date, amount: p.amount, document: invoiceRef(inv.id) })),
  );
  const advances = data.advances
    .filter((a) => a.ticketId === ticketId)
    .map((a) => ({ key: 'a' + a.id, date: a.date, amount: a.amount, document: a.requestId ? requestRef(a.requestId) : null }));
  return [...payments, ...advances].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.key.localeCompare(b.key));
}

/** QR reference by groups of five, as printed on the slips. */
export function groupedReference(number: string | undefined): string {
  const digits = (number ?? '').replace(/\s+/g, '');
  return /^\d+$/.test(digits) && digits.length > 5 ? digits.replace(/\B(?=(\d{5})+(?!\d))/g, ' ') : number ?? '';
}

/**
 * "Bulletins de versement" of the folder: the references registered for its documents, with their correction,
 * the deletion of an unused one, and the registration of a slip by hand.
 */
@Component({
  selector: 'lx-tickets-panel',
  imports: [FormsModule],
  template: `
    <details class="card tickets" [open]="opened()" (toggle)="opened.set($any($event.target).open)">
      <summary>
        <h2>{{ tx().folder.tickets.title }}</h2>
        @if (list(); as l) {
          <span class="count muted">{{ l.length }}</span>
        }
      </summary>
      <p class="note muted">{{ tx().folder.tickets.help }}</p>
      @switch (tickets().state) {
        @case ('loading') {
          <p class="muted">{{ tx().common.loading }}</p>
        }
        @case ('error') {
          <p class="problem">{{ tx().folder.tickets.loadFailed }}</p>
        }
        @case ('ready') {
          @for (t of list(); track t.id) {
            <div class="ticket">
              @if (editing() === t.id) {
                <form class="inline" (ngSubmit)="renumber(t)">
                  <label class="visually-hidden" [for]="'tk-' + t.id">{{ tx().folder.tickets.number }}</label>
                  <input [id]="'tk-' + t.id" name="number" class="input mono" maxlength="128" [(ngModel)]="draftNumber" />
                  <button type="submit" class="btn btn-small btn-primary" [disabled]="busy() || !draftNumber.trim()">{{ tx().folder.tickets.save }}</button>
                  <button type="button" class="btn btn-small" (click)="editing.set(null)">{{ tx().common.cancel }}</button>
                </form>
              } @else {
                <span class="number mono">{{ grouped(t.number) }}</span>
              }
              <span class="meta">
                @if (t.invoiceId) {
                  <button type="button" class="link" (click)="selectKey.emit('f' + t.invoiceId)">{{ tx().folder.tickets.forDocument(invoiceRef(t.invoiceId)) }}</button>
                } @else if (t.requestId) {
                  <button type="button" class="link" (click)="selectKey.emit('p' + t.requestId)">{{ tx().folder.tickets.forDocument(requestRef(t.requestId)) }}</button>
                } @else {
                  <span class="muted">{{ tx().folder.tickets.noDocument }}</span>
                }
                @if (clientName(t); as who) {
                  <span class="muted">· {{ who }}</span>
                }
                @if (t.cash) {
                  <span class="pill neutral">{{ tx().folder.tickets.cash }}</span>
                }
                @if (t.used) {
                  <span class="pill">{{ tx().folder.tickets.used }}</span>
                }
              </span>
              @let received = uses(t);
              @if (received.length) {
                <ul class="uses" [attr.aria-label]="tx().folder.tickets.receivedWith">
                  @for (u of received; track u.key) {
                    <li>
                      <button type="button" class="link" (click)="selectKey.emit(u.key)">
                        {{ tx().folder.tickets.received(formatDate(u.date), formatChf(u.amount), u.document) }}
                      </button>
                    </li>
                  }
                </ul>
              }
              @if (editing() !== t.id) {
                <span class="actions">
                  @if (can.renumber) {
                    <button type="button" class="link" (click)="startRenumber(t)">{{ tx().folder.tickets.renumber }}</button>
                  }
                  @if (can.delete && !t.used) {
                    <button type="button" class="link danger" [disabled]="busy()" (click)="remove(t)">
                      {{ confirming() === t.id ? tx().folder.tickets.confirmDelete : tx().folder.tickets.delete }}
                    </button>
                  }
                </span>
              }
            </div>
          } @empty {
            <p class="muted">{{ tx().folder.tickets.none }}</p>
          }
          @if (can.register) {
            <form class="register" (ngSubmit)="register()">
              <span class="label">{{ tx().folder.tickets.register }}</span>
              <div class="field">
                <label for="tk-ref">{{ tx().folder.tickets.reference }}</label>
                <input id="tk-ref" name="reference" class="input mono" maxlength="256" autocomplete="off" [(ngModel)]="reference" />
              </div>
              <div class="pair">
                <div class="field">
                  <label for="tk-doc">{{ tx().folder.tickets.document }}</label>
                  <select id="tk-doc" name="document" class="input" [(ngModel)]="document">
                    <option value="">{{ tx().folder.tickets.noDocument }}</option>
                    @for (d of documents(); track d.value) {
                      <option [value]="d.value">{{ d.label }}</option>
                    }
                  </select>
                </div>
                <div class="field">
                  <label for="tk-client">{{ tx().folder.tickets.client }}</label>
                  <select id="tk-client" name="client" class="input" [(ngModel)]="client">
                    <option value="">{{ tx().folder.tickets.anyClient }}</option>
                    @for (c of data().customers; track c.id) {
                      <option [value]="c.id">{{ name(c) }}</option>
                    }
                  </select>
                </div>
              </div>
              <button type="submit" class="btn" [disabled]="busy() || !reference.trim()">{{ tx().folder.tickets.register }}</button>
            </form>
          }
          @if (message(); as m) {
            <p [class.problem]="!m.ok" [class.ok]="m.ok" [attr.role]="m.ok ? 'status' : 'alert'">{{ m.text }}</p>
          }
        }
      }
    </details>
  `,
  styles: `
    summary { display: flex; align-items: center; gap: 8px; cursor: pointer; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary::before { content: '▸'; color: var(--muted); }
    details[open] summary::before { content: '▾'; }
    summary h2 { margin: 0; font-size: 15px; }
    .count { margin-left: auto; font-size: 13px; }
    .note { margin: 8px 0; font-size: 12px; }
    .ticket { display: flex; flex-direction: column; gap: 4px; padding: 10px 0; border-top: 1px solid var(--row-line); font-size: 13px; }
    .number { font-size: 13px; overflow-wrap: anywhere; }
    .meta, .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .link { padding: 0; border: 0; background: none; color: var(--accent); text-decoration: underline; cursor: pointer; font: inherit; font-size: 12px; }
    .link.danger { color: var(--danger); }
    .pill.neutral { background: var(--ground); color: var(--muted); }
    .uses { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
    .inline { display: flex; flex-wrap: wrap; gap: 6px; }
    .inline .input { flex: 1 1 180px; min-width: 0; }
    .register { display: flex; flex-direction: column; gap: 8px; padding-top: 12px; border-top: 1px solid var(--border); }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .register .btn { align-self: flex-start; }
    .ok { color: var(--ok); margin: 8px 0 0; font-size: 13px; }
    .problem { margin: 8px 0 0; }
  `,
})
export class TicketsPanel {
  private readonly api = inject(TicketsService);
  private readonly auth = inject(AuthService);

  /** The folder; its reload reloads the slips too. */
  readonly data = input.required<FolderData>();
  /** Show this item of the timeline. */
  readonly selectKey = output<string>();

  protected readonly tx = texts;
  protected readonly invoiceRef = invoiceRef;
  protected readonly requestRef = requestRef;
  protected readonly grouped = groupedReference;
  protected readonly formatChf = formatChf;
  protected readonly formatDate = formatDate;
  protected readonly can = {
    list: this.auth.hasGrant('invoicing:folder_content'),
    renumber: this.auth.hasGrant('invoicing:invoice_modify'),
    delete: this.auth.hasGrant('invoicing:folder_modify'),
    register: this.auth.hasGrant('invoicing:folder_modify'),
  };

  protected readonly opened = signal(false);
  protected readonly busy = signal(false);
  protected readonly editing = signal<number | null>(null);
  protected readonly confirming = signal<number | null>(null);
  protected readonly message = signal<{ text: string; ok: boolean } | null>(null);
  private readonly version = signal(0);
  protected draftNumber = '';
  protected reference = '';
  protected document = '';
  protected client = '';

  protected readonly tickets = toSignal(
    toObservable(computed(() => ({ folderId: this.data().folder.id, data: this.data(), version: this.version() }))).pipe(
      switchMap(({ folderId }): Observable<Loadable<Ticket[]>> =>
        this.can.list ? loadable(this.api.listTickets({ folderId })) : of({ state: 'ready', value: [] }),
      ),
    ),
    { initialValue: { state: 'loading' } as Loadable<Ticket[]> },
  );
  protected readonly list = computed(() => {
    const t = this.tickets();
    return t.state === 'ready' ? [...t.value].sort((a, b) => (b.id ?? 0) - (a.id ?? 0)) : null;
  });
  protected readonly documents = computed(() => [
    ...this.data().invoices.filter((i) => !i.paid).map((i) => ({ value: 'f' + i.id, label: invoiceRef(i.id) })),
    ...this.data().requests.filter((r) => !r.paid).map((r) => ({ value: 'p' + r.id, label: requestRef(r.id) })),
  ]);

  protected name = customerName;

  protected uses(t: Ticket): SlipUse[] {
    return slipUses(this.data(), t.id);
  }

  protected clientName(t: Ticket): string | null {
    const c = this.data().customers.find((x) => x.id === t.customerId);
    return c ? customerName(c) : null;
  }

  protected startRenumber(t: Ticket): void {
    this.message.set(null);
    this.draftNumber = t.number ?? '';
    this.editing.set(t.id);
  }

  protected renumber(t: Ticket): Promise<void> {
    return this.run(() => this.api.renumberTicket({ id: t.id, ticketNumberInput: { number: this.draftNumber.trim() } }), texts().folder.tickets.renumbered, () =>
      this.editing.set(null),
    );
  }

  protected remove(t: Ticket): Promise<void> {
    if (this.confirming() !== t.id) {
      this.confirming.set(t.id);
      return Promise.resolve();
    }
    this.confirming.set(null);
    return this.run(() => this.api.deleteTicket({ id: t.id }), texts().folder.tickets.deleted);
  }

  protected register(): Promise<void> {
    const doc = this.document;
    return this.run(
      () =>
        this.api.registerTicket({
          folderId: this.data().folder.id,
          ticketInput: {
            reference: this.reference.trim(),
            customerId: this.client ? Number(this.client) : undefined,
            invoiceId: doc.startsWith('f') ? Number(doc.slice(1)) : undefined,
            requestId: doc.startsWith('p') ? Number(doc.slice(1)) : undefined,
          },
        }),
      texts().folder.tickets.added,
      () => {
        this.reference = '';
        this.document = '';
        this.client = '';
      },
    );
  }

  private async run(call: () => Observable<unknown>, done: string, after?: () => void): Promise<void> {
    this.busy.set(true);
    this.message.set(null);
    try {
      await firstValueFrom(call(), { defaultValue: null });
      after?.();
      this.version.update((v) => v + 1);
      this.message.set({ text: done, ok: true });
    } catch (e: unknown) {
      this.message.set({ text: problemMessage(e), ok: false });
    } finally {
      this.busy.set(false);
    }
  }
}
