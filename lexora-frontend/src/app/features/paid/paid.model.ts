import { Folder, Invoice } from '../../api/generated';
import { plain } from '../../shared/text';
import { toCents } from '../../shared/money';

export interface PaidRow {
  invoice: Invoice;
  reference: string;
  folderName: string;
  /** Amount given up when the invoice was settled without being fully paid. */
  writtenOff: number;
}

/** The years in which invoices were paid, most recent first, with the current year always offered. */
export function paidYears(invoices: Invoice[], currentYear: number): number[] {
  const years = new Set<number>([currentYear]);
  invoices.forEach((i) => i.paidOn && years.add(Number(i.paidOn.slice(0, 4))));
  return [...years].sort((a, b) => b - a);
}

/** The invoices paid in the year, matching the text (reference, folder name or number), most recently paid first. */
export function paidRows(invoices: Invoice[], folders: Map<number, Folder>, year: number, text: string): PaidRow[] {
  const wanted = plain(text.trim());
  return invoices
    .filter((i) => i.paidOn?.startsWith(String(year)))
    .map((invoice) => {
      const folder = folders.get(invoice.folderId ?? -1);
      const folderName = folder?.name ?? '#' + invoice.folderId;
      const writtenOffCents = Math.max(0, toCents(invoice.amount) - toCents(invoice.paidSum));
      return { invoice, reference: 'F-' + invoice.id, folderName, writtenOff: writtenOffCents / 100 };
    })
    .filter((row) => !wanted || [row.reference, row.folderName, '#' + row.invoice.folderId].some((t) => plain(t).includes(wanted)))
    .sort((a, b) => (b.invoice.paidOn ?? '').localeCompare(a.invoice.paidOn ?? '') || (b.invoice.id ?? 0) - (a.invoice.id ?? 0));
}

export interface PaidTotals {
  count: number;
  amount: number;
  received: number;
  writtenOff: number;
}

export function paidTotals(rows: PaidRow[]): PaidTotals {
  const sum = (f: (r: PaidRow) => number | undefined) => rows.reduce((s, r) => s + toCents(f(r)), 0) / 100;
  return { count: rows.length, amount: sum((r) => r.invoice.amount), received: sum((r) => r.invoice.paidSum), writtenOff: sum((r) => r.writtenOff) };
}
