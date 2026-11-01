import { AdvanceRequest, Folder, Invoice } from '../../api/generated';
import { plain } from '../../shared/text';
import { toCents } from '../../shared/money';
import { invoiceRef, requestRef } from '../folder/timeline.model';

export type PaidKind = 'invoice' | 'request';

/** An invoice or an advance request that was paid or settled. */
export interface PaidDocument {
  kind: PaidKind;
  id: number;
  folderId?: number;
  date?: string;
  amount?: number;
  paidSum?: number;
  paidOn?: string;
  /** Payments of an invoice, advances received for a request. */
  payments: number;
}

export function paidInvoice(i: Invoice): PaidDocument {
  return { kind: 'invoice', id: i.id, folderId: i.folderId, date: i.date, amount: i.amount, paidSum: i.paidSum, paidOn: i.paidOn, payments: i.payments?.length ?? 0 };
}

export function paidRequest(r: AdvanceRequest): PaidDocument {
  return { kind: 'request', id: r.id, folderId: r.folderId, date: r.date, amount: r.amount, paidSum: r.paidSum, paidOn: r.paidOn, payments: r.advances?.length ?? 0 };
}

export interface PaidRow {
  doc: PaidDocument;
  /** F-12 or P-7. */
  reference: string;
  /** Element of the folder screen to show: f12 or p7. */
  element: string;
  folderName: string;
  /** Amount given up when the document was settled without being fully paid. */
  writtenOff: number;
}

/** The years in which documents were paid, most recent first, with the current year always offered. */
export function paidYears(docs: PaidDocument[], currentYear: number): number[] {
  const years = new Set<number>([currentYear]);
  docs.forEach((d) => d.paidOn && years.add(Number(d.paidOn.slice(0, 4))));
  return [...years].sort((a, b) => b - a);
}

/**
 * The documents of a kind (or all) paid in the year, matching the text (reference, folder name or number), most
 * recently paid first.
 */
export function paidRows(docs: PaidDocument[], folders: Map<number, Folder>, year: number, text: string, kind: PaidKind | 'all' = 'all'): PaidRow[] {
  const wanted = plain(text.trim());
  return docs
    .filter((d) => d.paidOn?.startsWith(String(year)) && (kind === 'all' || d.kind === kind))
    .map((doc) => {
      const folderName = folders.get(doc.folderId ?? -1)?.name ?? '#' + doc.folderId;
      const writtenOff = Math.max(0, toCents(doc.amount) - toCents(doc.paidSum)) / 100;
      const invoice = doc.kind === 'invoice';
      return { doc, reference: invoice ? invoiceRef(doc.id) : requestRef(doc.id), element: (invoice ? 'f' : 'p') + doc.id, folderName, writtenOff };
    })
    .filter((row) => !wanted || [row.reference, row.folderName, '#' + row.doc.folderId].some((t) => plain(t).includes(wanted)))
    .sort((a, b) => (b.doc.paidOn ?? '').localeCompare(a.doc.paidOn ?? '') || (b.doc.date ?? '').localeCompare(a.doc.date ?? '') || b.doc.id - a.doc.id);
}

export interface PaidTotals {
  count: number;
  amount: number;
  received: number;
  writtenOff: number;
}

export function paidTotals(rows: PaidRow[]): PaidTotals {
  const sum = (f: (r: PaidRow) => number | undefined) => rows.reduce((s, r) => s + toCents(f(r)), 0) / 100;
  return { count: rows.length, amount: sum((r) => r.doc.amount), received: sum((r) => r.doc.paidSum), writtenOff: sum((r) => r.writtenOff) };
}
