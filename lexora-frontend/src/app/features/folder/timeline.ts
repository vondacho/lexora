import { Component, computed, ElementRef, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HonorariesService } from '../../api/generated';
import { ChfPipe, SwissDatePipe } from '../../shared/format';
import { fromCents, toCents, todayIso } from '../../shared/money';
import { problemMessage } from '../../shared/problem';
import { texts } from '../../i18n/i18n';
import { ENTRY_TYPES, EntryType, rateOf, typeNamedBy } from './entry-type';
import { sessionCents } from './edit.model';
import { FolderStore } from './folder-store';
import { Category, groupByMonth, TimelineItem } from './timeline.model';

type Filter = 'all' | Category;

const FILTERS: Filter[] = ['all', 'session', 'billing', 'cash'];

/** The folder's events month by month, with a quick entry of a session. */
@Component({
  selector: 'lx-timeline',
  imports: [FormsModule, ChfPipe, SwissDatePipe],
  templateUrl: './timeline.html',
  styleUrl: './timeline.css',
})
export class Timeline {
  private readonly store = inject(FolderStore);
  private readonly honoraries = inject(HonorariesService);

  readonly folderId = input.required<number>();
  readonly items = input.required<TimelineItem[]>();
  readonly selectedKey = input<string | null>(null);
  readonly canRecord = input(false);
  readonly selectItem = output<TimelineItem>();

  private readonly minutesInput = viewChild<ElementRef<HTMLInputElement>>('minutesInput');

  protected readonly tx = texts;
  protected readonly filters = FILTERS;
  protected readonly filter = signal<Filter>('all');
  protected readonly months = computed(() => {
    const filter = this.filter();
    return groupByMonth(this.items().filter((i) => filter === 'all' || i.category === filter || (filter === 'billing' && i.category === 'opening')));
  });

  // quick entry of an activity
  protected readonly wordings = computed(() => {
    const list = this.store.wordings().map((w) => w.text ?? '').filter(Boolean);
    return list.length ? list : texts().folder.quick.defaultWordings;
  });
  protected readonly settings = this.store.settings;
  protected date = todayIso();
  protected minutes = 60;
  protected readonly types = ENTRY_TYPES;
  protected readonly type = signal<EntryType>('consultation');
  /** The type was chosen in the list: a wording that names none does not change it. */
  private typeChosen = false;
  protected readonly description = signal(texts().folder.entryTypes.consultation);
  /** The rate typed for this entry (null: the field was emptied); undefined: the one of the type. Forgotten in another folder. */
  private readonly typedRate = linkedSignal<number, number | null | undefined>({ source: this.folderId, computation: () => undefined });
  protected readonly minutesValue = signal(60);
  protected readonly rate = computed(() => {
    const typed = this.typedRate();
    return typed === undefined ? this.rateOf(this.type()) : typed;
  });
  /** The field of the expenses: what is typed, shown with centimes once left. Forgotten in another folder like the rate. */
  protected readonly expenseField = linkedSignal<number, number | string | null>({ source: this.folderId, computation: () => '0.00' });
  protected readonly expense = computed(() => Math.max(0, fromCents(toCents(Number(this.expenseField()) || 0))));
  protected readonly amount = computed(() => fromCents(sessionCents(this.minutesValue(), this.rate() ?? 0, [{ amount: this.expense() }])));
  protected readonly complete = computed(() => {
    const rate = this.rate();
    return (this.minutesValue() > 0 || this.expense() > 0) && rate !== null && rate >= 0;
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saved = signal<string | null>(null);

  /** Called by the "+ Activité" button of the page. */
  focusQuickEntry(): void {
    const input = this.minutesInput()?.nativeElement;
    input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input?.focus();
    input?.select();
  }

  protected rateOf(type: EntryType): number {
    return rateOf(type, this.settings());
  }

  protected onDescription(text: string): void {
    this.description.set(text);
    const named = typeNamedBy(text);
    if (named) {
      this.typeChosen = false;
      this.type.set(named);
    } else if (!this.typeChosen) {
      this.type.set('other');
    }
  }

  /** The type chosen gives its rate, and its name as wording unless another was written. */
  protected onType(type: EntryType): void {
    const names = texts().folder.entryTypes;
    const wording = this.description().trim();
    if (!wording || Object.values(names).includes(wording)) {
      this.description.set(type === 'other' ? '' : names[type]);
    }
    this.typeChosen = true;
    this.type.set(type);
    this.typedRate.set(undefined);
  }

  protected onRate(value: number | null): void {
    this.typedRate.set(value);
  }

  protected onMinutes(value: number | null): void {
    this.minutes = value ?? 0;
    this.minutesValue.set(Math.max(0, Math.round(value ?? 0)));
  }

  protected async record(): Promise<void> {
    const hourlyRate = this.rate();
    if (this.saving() || !this.complete() || hourlyRate === null || !this.date) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.saved.set(null);
    this.honoraries
      .recordHonorary({
        folderId: this.folderId(),
        honoraryInput: {
          date: this.date,
          description: this.description().trim() || undefined,
          minutes: this.minutesValue(),
          hourlyRate,
          expenses: this.expense() > 0 ? [{ amount: this.expense() }] : undefined,
        },
      })
      .subscribe({
        next: async (honorary) => {
          await this.store.reload();
          this.saving.set(false);
          this.typedRate.set(undefined);
          this.expenseField.set('0.00');
          this.saved.set(texts().folder.quick.added(honorary.description ?? texts().folder.timeline.session, honorary.date?.split('-').reverse().join('.') ?? ''));
        },
        error: (e: unknown) => {
          this.saving.set(false);
          this.error.set(problemMessage(e, texts().folder.quick.failed));
        },
      });
  }
}
