import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, firstValueFrom, forkJoin, of } from 'rxjs';
import { AdvanceRequestsService, Folder, FoldersService, InvoicesService } from '../../api/generated';
import { AuthService } from '../../core/auth.service';
import { texts } from '../../i18n/i18n';
import { ChfPipe, formatChf, SwissDatePipe } from '../../shared/format';
import { PaidDocument, paidInvoice, PaidKind, paidRequest, paidRows, paidTotals, paidYears } from './paid.model';

/** "Documents payés": the invoices and advance requests paid or settled, year by year. */
@Component({
  selector: 'lx-paid-page',
  imports: [FormsModule, RouterLink, ChfPipe, SwissDatePipe],
  template: `
    <a routerLink="/debiteurs" class="back">{{ tx().paid.back }}</a>
    <h1>{{ tx().shell.nav.paid }}</h1>
    <p class="muted intro">{{ tx().paid.intro }}</p>

    @if (!allowed) {
      <p class="card muted">{{ tx().common.noRights }}</p>
    } @else {
      @switch (state()) {
        @case ('loading') {
          <p class="muted">{{ tx().paid.loading }}</p>
        }
        @case ('error') {
          <p class="problem">{{ tx().paid.failed }}</p>
        }
        @case ('ready') {
          <div class="bar">
            <div class="years" role="group" [attr.aria-label]="tx().paid.year">
              @for (y of years(); track y) {
                <button type="button" class="chip" [class.on]="year() === y" [attr.aria-pressed]="year() === y" (click)="year.set(y)">{{ y }}</button>
              }
            </div>
            <div class="years" role="group" [attr.aria-label]="tx().paid.kind">
              @for (k of kinds; track k) {
                <button type="button" class="chip" [class.on]="kind() === k" [attr.aria-pressed]="kind() === k" (click)="kind.set(k)">{{ tx().paid.kinds[k] }}</button>
              }
            </div>
            <div class="field search">
              <label for="paid-search" class="visually-hidden">{{ tx().paid.search }}</label>
              <input id="paid-search" type="search" class="input" [placeholder]="tx().paid.searchHint" [ngModel]="text()" (ngModelChange)="text.set($event)" />
            </div>
          </div>

          <div class="tiles">
            <div class="tile"><span class="label">{{ tx().paid.invoiced }}</span><span class="value">{{ totals().amount | chf }}</span><span class="note">{{ tx().paid.count(totals().count) }}</span></div>
            <div class="tile"><span class="label">{{ tx().paid.received }}</span><span class="value">{{ totals().received | chf }}</span></div>
            <div class="tile"><span class="label">{{ tx().paid.writtenOff }}</span><span class="value" [class.warn]="totals().writtenOff > 0">{{ totals().writtenOff | chf }}</span><span class="note">{{ tx().paid.writtenOffNote }}</span></div>
          </div>

          @if (rows().length === 0) {
            <p class="card muted">{{ text().trim() ? tx().paid.noMatch : tx().paid.none(year()) }}</p>
          } @else {
            <div class="card table-box">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{{ tx().paid.columns.reference }}</th>
                    <th scope="col">{{ tx().paid.columns.folder }}</th>
                    <th scope="col">{{ tx().paid.columns.date }}</th>
                    <th scope="col" class="num">{{ tx().paid.columns.amount }}</th>
                    <th scope="col">{{ tx().paid.columns.paidOn }}</th>
                    <th scope="col">{{ tx().paid.columns.means }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of rows(); track r.element) {
                    <tr>
                      <td class="mono" [attr.data-label]="tx().paid.columns.reference">
                        <a [routerLink]="['/dossiers', r.doc.folderId]" [queryParams]="{ element: r.element }">{{ r.reference }}</a>
                      </td>
                      <td [attr.data-label]="tx().paid.columns.folder">{{ r.folderName }}</td>
                      <td class="mono" [attr.data-label]="tx().paid.columns.date">{{ r.doc.date | swissDate }}</td>
                      <td class="mono num" [attr.data-label]="tx().paid.columns.amount">{{ r.doc.amount | chf }}</td>
                      <td class="mono" [attr.data-label]="tx().paid.columns.paidOn">{{ r.doc.paidOn | swissDate }}</td>
                      <td [attr.data-label]="tx().paid.columns.means">
                        @if (r.writtenOff > 0) {
                          <span class="settled">{{ tx().paid.settled(chf(r.writtenOff)) }}</span>
                        } @else {
                          <span class="muted">{{ tx().paid.payments(r.doc.payments, r.doc.kind === 'request') }}</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }
      }
    }
  `,
  styles: `
    .back { display: inline-block; margin-bottom: 8px; font-size: 14px; }
    .intro { margin: 4px 0 16px; }
    .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
    .years { display: flex; flex-wrap: wrap; gap: 6px; }
    .bar > .years + .years { margin-right: auto; padding-left: 12px; border-left: 1px solid var(--border); }
    .chip { min-height: 34px; padding: 0 12px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface); font: inherit; font-size: 13px; cursor: pointer; }
    .chip.on { border-color: var(--ink); background: var(--ink); color: #fff; font-weight: 600; }
    .search { flex: 0 1 300px; margin: 0; }
    .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .tile { display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; border: 1px solid var(--border); border-radius: var(--radius-card); background: var(--surface); }
    .tile .label, .tile .note { color: var(--muted); font-size: 12px; }
    .tile .value { font-family: var(--mono); font-size: 20px; }
    .tile .value.warn { color: var(--warn); }
    .table-box { padding: 0; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { padding: 10px 14px; border-bottom: 1px solid var(--row-line); text-align: left; white-space: nowrap; }
    th { color: var(--muted); font-size: 12px; font-weight: 500; }
    td:nth-child(2) { white-space: normal; }
    .num { text-align: right; }
    .settled { color: var(--warn-ink); }
    tbody tr:last-child td { border-bottom: 0; }
    @media (max-width: 640px) {
      thead { display: none; }
      table, tbody, tr, td { display: block; }
      tr { padding: 10px 14px; border-bottom: 1px solid var(--row-line); }
      td { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; border: 0; white-space: normal; }
      td::before { content: attr(data-label); color: var(--muted); font-size: 12px; }
    }
  `,
})
export class PaidPage {
  private readonly invoices = inject(InvoicesService);
  private readonly requests = inject(AdvanceRequestsService);
  private readonly foldersApi = inject(FoldersService);

  protected readonly tx = texts;
  protected readonly allowed = inject(AuthService).hasGrant('invoicing:debtors_payed');
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  private readonly paid = signal<PaidDocument[]>([]);
  private readonly folders = signal(new Map<number, Folder>());
  private readonly currentYear = new Date().getFullYear();
  protected readonly year = signal(this.currentYear);
  protected readonly text = signal('');
  protected readonly kinds: (PaidKind | 'all')[] = ['all', 'invoice', 'request'];
  protected readonly kind = signal<PaidKind | 'all'>('all');

  protected readonly years = computed(() => paidYears(this.paid(), this.currentYear));
  protected readonly rows = computed(() => paidRows(this.paid(), this.folders(), this.year(), this.text(), this.kind()));
  protected readonly totals = computed(() => paidTotals(this.rows()));
  protected readonly chf = formatChf;

  constructor() {
    if (this.allowed) {
      void this.load();
    }
  }

  private async load(): Promise<void> {
    try {
      const { invoices, requests, folders } = await firstValueFrom(
        forkJoin({
          invoices: this.invoices.listInvoicesByStatus({ status: 'paid' }),
          requests: this.requests.listAdvanceRequestsByStatus({ status: 'paid' }),
          // without the folder search right, folders show by number
          folders: this.foldersApi.searchFolders({}).pipe(catchError(() => of([] as Folder[]))),
        }),
      );
      this.paid.set([...invoices.map(paidInvoice), ...requests.map(paidRequest)]);
      this.folders.set(new Map(folders.map((f) => [f.id, f])));
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }
}
