import { InvoicingSettings } from '../../api/generated';

/** What an entry is, for the hourly rate proposed. It is not recorded: the wording says it, or the choice made by hand. */
export type EntryType = 'consultation' | 'interview' | 'correspondence' | 'other';

export const ENTRY_TYPES: EntryType[] = ['consultation', 'interview', 'correspondence', 'other'];

const WORDS: [RegExp, EntryType][] = [
  [/consultation|séance|session/i, 'consultation'],
  [/entretien|interview/i, 'interview'],
  [/correspond[ae]nce|\blettre|\bletter/i, 'correspondence'],
];

/** The type the wording names, or null. */
export function typeNamedBy(wording: string): EntryType | null {
  return WORDS.find(([words]) => words.test(wording))?.[1] ?? null;
}

/** The badge of the timeline: Consultation, Entretien, Lettre, and H for the other honoraires. */
export const TYPE_LETTERS: Record<EntryType, string> = { consultation: 'C', interview: 'E', correspondence: 'L', other: 'H' };

/** The hourly rate of the settings for this type. */
export function rateOf(type: EntryType, settings: InvoicingSettings): number {
  switch (type) {
    case 'consultation': return settings.meetingHourlyRate;
    case 'interview': return settings.interviewHourlyRate ?? settings.standardHourlyRate;
    case 'correspondence': return settings.correspondenceHourlyRate ?? settings.standardHourlyRate;
    case 'other': return settings.standardHourlyRate;
  }
}
