import { afterNextRender, Component, computed, ElementRef, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DocumentPreview } from '../../api/generated';
import { texts } from '../../i18n/i18n';
import { ChfPipe, formatDate } from '../../shared/format';
import { RichEditor } from '../templates/rich-editor';

/** What was decided in the preview. */
export interface PreviewChoice {
  /** The letter as edited; undefined when it was left as the template gives it. */
  content: string | undefined;
  qrBill: boolean;
}

/** The PDF gives no height to an empty paragraph, the editor does: keep the empty lines. */
export function keepEmptyLines(html: string): string {
  return html.replace(/<p([^>]*)><\/p>/g, '<p$1>&nbsp;</p>');
}

/**
 * A document before its PDF: the letter can be edited, the honoraries only read, the QR-bill left out.
 * The document itself is in French, whatever the language of the interface.
 */
@Component({
  selector: 'lx-document-preview',
  imports: [FormsModule, ChfPipe, RichEditor],
  template: `
    <dialog #dialog aria-labelledby="preview-title" (keydown.escape)="onEscape($event)" (cancel)="onEscape($event)" (close)="closed.emit()">
      <header>
        <h2 id="preview-title">{{ tx().folder.preview.title }}</h2>
        <p class="muted">{{ tx().folder.preview.help }}</p>
      </header>

      <div class="sheets">
        @for (page of pages(); track page) {
          @if (page === 'LETTER') {
            <section class="sheet" [attr.aria-label]="tx().folder.preview.letter">
              <h3>{{ tx().folder.preview.letter }}</h3>
              @if (preview().copies.length > 1) {
                <div class="choices" role="group" [attr.aria-label]="tx().folder.preview.copies">
                  @for (c of preview().copies; track $index) {
                    <button type="button" class="chip" [class.on]="copy() === $index" [attr.aria-pressed]="copy() === $index" (click)="copy.set($index)">{{ c.addresses[0][1] }}</button>
                  }
                  <span class="muted note">{{ tx().folder.preview.sameText }}</span>
                </div>
              }
              <div lang="fr" class="paper">
                @for (address of preview().copies[copy()].addresses; track $index) {
                  <p class="address">
                    @for (line of address; track $index) { {{ line }}<br /> }
                  </p>
                }
                <div class="refs">
                  <span class="small">N.réf. : {{ preview().reference }}<br />No TVA : {{ preview().vatNumber }}</span>
                  <span>{{ preview().city }}, le {{ date() }}</span>
                </div>
                <p id="preview-letter-title" class="letter-title">{{ preview().title }}</p>
                <lx-rich-editor [content]="preview().content" labelledBy="preview-letter-title" (contentChange)="onEdit($event)" />
                <p class="signature">{{ preview().signature }}</p>
              </div>
            </section>
          } @else if (preview().statement; as s) {
            <section class="sheet" [attr.aria-label]="tx().folder.preview.statement">
              <h3>{{ tx().folder.preview.statement }} <span class="muted">· {{ tx().folder.preview.readOnly }}</span></h3>
              <table lang="fr">
                <thead>
                  <tr><th>Facture</th><th></th><th class="num">minutes</th><th class="num">tarif</th><th class="num">frais</th><th class="num">montant</th></tr>
                </thead>
                <tbody>
                  @for (l of s.lines; track $index) {
                    <tr>
                      <td>{{ swiss(l.date) }}</td><td>{{ l.description }}</td><td class="num">{{ l.minutes }}</td>
                      <td class="num">{{ l.hourlyRate | chf }}</td><td class="num">{{ l.expenses | chf }}</td><td class="num">{{ l.amount | chf }}</td>
                    </tr>
                  }
                  <tr class="sum"><td colspan="5">honoraires</td><td class="num">{{ s.honorariesSum | chf }}</td></tr>
                  @if (s.discount) {
                    <tr><td colspan="5">remise</td><td class="num">{{ s.discount | chf }}</td></tr>
                  }
                  <tr><td colspan="5">tva {{ s.taxRatePercent }} %</td><td class="num">{{ s.tax | chf }}</td></tr>
                  <tr class="total"><td colspan="5">total</td><td class="num">{{ s.total | chf }}</td></tr>
                </tbody>
                @for (b of s.balances; track $index) {
                  <tbody>
                    @if (b.customerName) {
                      <tr class="sum"><td colspan="5">{{ b.customerName }}, à charge</td><td class="num">{{ b.toBear | chf }}</td></tr>
                    }
                    @for (a of b.advances; track $index) {
                      <tr><td>{{ swiss(a.date) }}</td><td colspan="4">acompte</td><td class="num">{{ a.amount | chf }}</td></tr>
                    }
                    <tr><td colspan="5">acomptes</td><td class="num">{{ b.advancesSum | chf }}</td></tr>
                    <tr class="total"><td colspan="5">solde dû</td><td class="num">{{ b.due | chf }}</td></tr>
                  </tbody>
                }
              </table>
            </section>
          }
        }

        <section class="sheet" [attr.aria-label]="tx().folder.preview.qr">
          <h3>{{ tx().folder.preview.qr }}</h3>
          <label class="check">
            <input id="preview-qr" type="checkbox" [disabled]="!qrPossible()" [ngModel]="qrBill() && qrPossible()" (ngModelChange)="qrBill.set($event)" />
            {{ tx().folder.detail.qrBill }}
          </label>
          @if (!qrAvailable()) {
            <p class="muted note">{{ tx().folder.detail.qrUnavailable }}</p>
          } @else if (!qrPossible()) {
            <p class="muted note">{{ tx().folder.preview.nothingToPay }}</p>
          } @else if (qrBill()) {
            <ul>
              @for (c of qrCopies(); track $index) {
                <li>{{ c.qrBillDebtor }} : <span class="mono">{{ c.qrBillAmount | chf }}</span></li>
              }
            </ul>
          }
        </section>
      </div>

      <footer>
        @if (error(); as message) {
          <p class="problem" role="alert">{{ message }}</p>
        }
        @if (confirming()) {
          <p class="warn-note" role="status">{{ tx().folder.preview.losesText }}</p>
        }
        <button type="button" class="btn" [disabled]="busy()" (click)="leave()">{{ confirming() ? tx().folder.preview.drop : tx().common.cancel }}</button>
        <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="confirm()">
          {{ busy() ? tx().folder.detail.preparingPdf : tx().folder.preview.generate }}
        </button>
      </footer>
    </dialog>
  `,
  styleUrl: './document-preview.css',
})
export class DocumentPreviewDialog {
  readonly preview = input.required<DocumentPreview>();
  /** The choice made before the preview, where it can still be changed. */
  readonly qrWanted = input(true);
  readonly qrAvailable = input(true);
  /** The PDF is being prepared. */
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly generate = output<PreviewChoice>();
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly tx = texts;
  protected readonly swiss = (iso: string | undefined) => (iso ? formatDate(iso) : '');
  protected readonly edited = signal<string | null>(null);
  protected readonly copy = signal(0);
  protected readonly confirming = signal(false);
  protected readonly qrBill = linkedSignal(() => this.qrWanted());
  protected readonly qrCopies = computed(() => this.preview().copies.filter((c) => c.qrBillAmount !== undefined));
  protected readonly qrPossible = computed(() => this.qrAvailable() && this.qrCopies().length > 0);
  /** Each section once: a template may repeat the letter. */
  protected readonly pages = computed(() => [...new Set(this.preview().pages)]);
  protected readonly date = computed(() => {
    const iso = this.preview().date;
    return iso ? new Intl.DateTimeFormat('fr-CH', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso + 'T00:00:00')) : '';
  });

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected confirm(): void {
    const edited = this.edited();
    this.confirming.set(false);
    this.generate.emit({ content: edited === null ? undefined : keepEmptyLines(edited), qrBill: this.qrBill() && this.qrPossible() });
  }

  /** Asks for a second click when the letter was edited: its text is kept nowhere. */
  protected leave(): void {
    if (this.edited() !== null && !this.confirming()) {
      this.confirming.set(true);
    } else {
      this.dialog().nativeElement.close();
    }
  }

  protected onEdit(html: string): void {
    this.edited.set(html);
    this.confirming.set(false);
  }

  /** The key is listened to as well: the text editor keeps it from the dialog. */
  protected onEscape(event: Event): void {
    event.preventDefault();
    if (!this.busy()) {
      this.leave();
    }
  }
}
