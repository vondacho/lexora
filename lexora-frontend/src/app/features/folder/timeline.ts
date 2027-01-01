import { Component, computed, ElementRef, inject, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HonorariesService } from '../../api/generated';
import { ChfPipe, SwissDatePipe } from '../../shared/format';
import { fromCents, toCents, todayIso } from '../../shared/money';
import { problemMessage } from '../../shared/problem';
import { texts } from '../../i18n/i18n';
import { FolderStore } from './folder-store';
import { Category, groupByMonth, TimelineItem } from './timeline.model';

type Filter = 'all' | Category;

/** The hourly rate of the settings for sessions or for other services, or one typed by hand. */
type Tariff = 'meeting' | 'standard' | 'free';

const tariffFor = (wording: string): Tariff => (/consultation|séance|session/i.test(wording) ? 'meeting' : 'standard');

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
    const list = this.store.wordings().map((w) => w.text ?? '').filter(Boolean);
    return list.length ? list : texts().folder.quick.defaultWordings;
  });
  protected readonly settings = this.store.settings;
  protected date = todayIso();
  protected minutes = 60;
  protected readonly description = signal(texts().folder.quick.defaultWordings[0]);
  /** Follows the wording, unless a rate was typed: that one stays until another is chosen or another folder is shown. */
  protected readonly tariff = linkedSignal<number, Tariff>({
    source: this.folderId,
    computation: () => tariffFor(untracked(this.description)),
  });
  /** The rate typed by hand; null when the field was emptied. */
  private readonly freeRate = signal<number | null>(null);
  protected readonly minutesValue = signal(60);
  protected readonly rate = computed(() => {
    switch (this.tariff()) {
      case 'meeting': return this.settings().meetingHourlyRate;
      case 'standard': return this.settings().standardHourlyRate;
      case 'free': return this.freeRate();
    }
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
    if (this.tariff() !== 'free') {
      this.tariff.set(tariffFor(text));
    }
  }

  protected onTariff(tariff: Tariff): void {
    // a free rate starts from the one shown
    this.freeRate.set(this.rate());
    this.tariff.set(tariff);
  }

  protected onRate(value: number | null): void {
    this.freeRate.set(value);
    this.tariff.set('free');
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
          this.saved.set(texts().folder.quick.added(honorary.description ?? texts().folder.timeline.session, honorary.date?.split('-').reverse().join('.') ?? ''));
        },
        error: (e: unknown) => {
          this.saving.set(false);
          this.error.set(problemMessage(e, texts().folder.quick.failed));
        },
      });
  }
}
