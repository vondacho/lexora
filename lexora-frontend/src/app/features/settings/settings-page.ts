import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';
import { FoldersService, FolderStatus, InvoicingSettings, SettingsService, TemplatesService, Wording } from '../../api/generated';
import { AuthService } from '../../core/auth.service';
import { texts } from '../../i18n/i18n';
import { problemMessage } from '../../shared/problem';

type ListKind = 'statuses' | 'wordings';
interface Entry {
  id: number;
  text: string;
}

/** "Paramètres": invoicing defaults, the net VAT rate (changed on the VAT page), folder statuses, session wordings. */
@Component({
  selector: 'lx-settings-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './settings-page.html',
  styleUrl: './settings-page.css',
})
export class SettingsPage {
  private readonly settings = inject(SettingsService);
  private readonly folders = inject(FoldersService);
  private readonly templates = inject(TemplatesService);
  private readonly auth = inject(AuthService);

  protected readonly tx = texts;
  protected readonly can = {
    invoicing: this.auth.hasGrant('invoicing:parameters_modify'),
    vat: this.auth.hasGrant('booking:tax_summary'),
    statuses: this.auth.hasGrant('invoicing:folder_status_modify'),
    wordings: this.auth.hasGrant('invoicing:wordings_modify'),
  };

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected invoicing: InvoicingSettings = { meetingHourlyRate: 0, standardHourlyRate: 0, vatRatePercent: 0 };
  protected readonly netVatRate = signal<number | null>(null);
  protected readonly lists = signal<Record<ListKind, Entry[]>>({ statuses: [], wordings: [] });
  protected readonly drafts: Record<ListKind, string> = { statuses: '', wordings: '' };

  protected readonly busy = signal<string | null>(null);
  protected readonly message = signal<{ part: string; text: string; ok: boolean } | null>(null);
  protected readonly kinds: ListKind[] = ['statuses', 'wordings'];
  protected readonly canEdit = computed(() => ({ statuses: this.can.statuses, wordings: this.can.wordings }));

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [invoicing, booking, statuses, wordings] = await firstValueFrom(
        forkJoin([
          this.settings.getInvoicingSettings(),
          this.settings.getBookingSettings(),
          this.folders.listFolderStatuses(),
          this.templates.listWordings(),
        ]),
      );
      this.invoicing = { ...invoicing };
      this.netVatRate.set(booking.vatRatePercent);
      this.lists.set({ statuses: toEntries(statuses, (s) => s.name), wordings: toEntries(wordings, (w) => w.text) });
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }

  protected async saveInvoicing(): Promise<void> {
    this.busy.set('invoicing');
    this.message.set(null);
    try {
      const saved = await firstValueFrom(this.settings.changeInvoicingSettings({ invoicingSettings: cleanInvoicing(this.invoicing) }));
      this.invoicing = { ...saved };
      this.message.set({ part: 'invoicing', text: texts().settings.invoicing.saved, ok: true });
    } catch (e) {
      this.message.set({ part: 'invoicing', text: problemMessage(e, texts().settings.invoicing.failed), ok: false });
    } finally {
      this.busy.set(null);
    }
  }

  protected async add(kind: ListKind): Promise<void> {
    const text = this.drafts[kind].trim();
    if (!text || this.busy()) {
      return;
    }
    this.busy.set(kind);
    this.message.set(null);
    try {
      const entry =
        kind === 'statuses'
          ? fromStatus(await firstValueFrom(this.folders.addFolderStatus({ folderStatusInput: { name: text } })))
          : fromWording(await firstValueFrom(this.templates.addWording({ wordingInput: { text } })));
      this.lists.update((l) => ({ ...l, [kind]: sortEntries([...l[kind], entry]) }));
      this.drafts[kind] = '';
    } catch (e) {
      this.message.set({ part: kind, text: problemMessage(e), ok: false });
    } finally {
      this.busy.set(null);
    }
  }

  protected async remove(kind: ListKind, entry: Entry): Promise<void> {
    this.busy.set(kind);
    this.message.set(null);
    try {
      await firstValueFrom(
        kind === 'statuses' ? this.folders.deleteFolderStatus({ id: entry.id }) : this.templates.deleteWording({ id: entry.id }),
      );
      this.lists.update((l) => ({ ...l, [kind]: l[kind].filter((e) => e.id !== entry.id) }));
    } catch (e) {
      this.message.set({ part: kind, text: problemMessage(e), ok: false });
    } finally {
      this.busy.set(null);
    }
  }
}

function toEntries<T extends { id?: number }>(items: T[], text: (item: T) => string | undefined): Entry[] {
  return sortEntries(items.map((i) => ({ id: i.id ?? 0, text: text(i) ?? '' })));
}

const fromStatus = (s: FolderStatus): Entry => ({ id: s.id ?? 0, text: s.name ?? '' });
const fromWording = (w: Wording): Entry => ({ id: w.id ?? 0, text: w.text ?? '' });

function sortEntries(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => a.text.localeCompare(b.text, 'fr'));
}

/** Empty fields become absent (delays) or are left to the API's validation (rates). */
function cleanInvoicing(s: InvoicingSettings): InvoicingSettings {
  const vatNumber = s.vatNumber?.trim();
  return {
    ...s,
    invoiceDelayDays: s.invoiceDelayDays ?? 0,
    requestDelayDays: s.requestDelayDays ?? 0,
    vatNumber: vatNumber ? vatNumber : undefined,
  };
}
