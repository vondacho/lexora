import { Component, computed, ElementRef, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HonorariesService } from '../../api/generated';
import { ChfPipe, SwissDatePipe } from '../../shared/format';
import { fromCents, toCents, todayIso } from '../../shared/money';
import { problemMessage } from '../../shared/problem';
import { texts } from '../../i18n/i18n';
import { FolderStore } from './folder-store';
import { Category, groupByMonth, TimelineItem } from './timeline.model';

type Filter = 'all' | Category;

/** Wordings charged at the meeting rate of the settings (« séance » in the PHP application's); others at the standard one. */
const MEETING = /consultation|séance|session/i;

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

  // quick entry of a session
  protected readonly wordings = computed(() => {
    // the usual ones first, then the office's own
    const own = this.store.wordings().map((w) => w.text ?? '').filter(Boolean);
    return [...new Set([...texts().folder.quick.defaultWordings, ...own])];
  });
  protected readonly settings = this.store.settings;
  protected date = todayIso();
  protected minutes = 60;
  protected readonly description = signal(texts().folder.quick.defaultWordings[0]);
  private readonly defaultRate = computed(() =>
    MEETING.test(this.description()) ? this.settings().meetingHourlyRate : this.settings().standardHourlyRate,
  );
  /** The rate typed for this entry (null: the field was emptied); undefined: the default one. Forgotten in another folder. */
  private readonly typedRate = linkedSignal<number, number | null | undefined>({ source: this.folderId, computation: () => undefined });
  protected readonly minutesValue = signal(60);
  protected readonly rate = computed(() => {
    const typed = this.typedRate();
    return typed === undefined ? this.defaultRate() : typed;
  });
  protected readonly amount = computed(() => fromCents(Math.round((toCents(this.rate() ?? 0) * this.minutesValue()) / 60)));
  protected readonly complete = computed(() => {
    const rate = this.rate();
    return this.minutesValue() > 0 && rate !== null && rate >= 0;
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saved = signal<string | null>(null);

  /** Called by the "+ Consultation" button of the page. */
  focusQuickEntry(): void {
    const input = this.minutesInput()?.nativeElement;
    input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input?.focus();
    input?.select();
  }

  protected onDescription(text: string): void {
    this.description.set(text);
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
        },
      })
      .subscribe({
        next: async (honorary) => {
          await this.store.reload();
          this.saving.set(false);
          this.typedRate.set(undefined);
          this.saved.set(texts().folder.quick.added(honorary.description ?? texts().folder.timeline.session, honorary.date?.split('-').reverse().join('.') ?? ''));
        },
        error: (e: unknown) => {
          this.saving.set(false);
          this.error.set(problemMessage(e, texts().folder.quick.failed));
        },
      });
  }
}
