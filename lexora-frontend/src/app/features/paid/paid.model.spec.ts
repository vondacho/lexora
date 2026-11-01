import { AdvanceRequest, Folder, Invoice } from '../../api/generated';
import { paidInvoice, paidRequest, paidRows, paidTotals, paidYears } from './paid.model';

const invoices: Invoice[] = [
  { id: 1, folderId: 2, amount: 432.4, paidSum: 432.4, paidOn: '2026-03-10', payments: [{ id: 1 }] },
  { id: 2, folderId: 3, amount: 1081, paidSum: 1000, paidOn: '2026-05-02' },
  { id: 3, folderId: 2, amount: 200, paidSum: 200, paidOn: '2025-12-20' },
  { id: 4, folderId: 3, amount: 50, paidSum: 0 },
];
const requests: AdvanceRequest[] = [
  { id: 7, folderId: 2, amount: 500, paidSum: 500, paidOn: '2026-04-01', advances: [{ id: 1 }, { id: 2 }] },
  { id: 8, folderId: 3, amount: 300, paidSum: 0 },
];
const docs = [...invoices.map(paidInvoice), ...requests.map(paidRequest)];
const folders = new Map<number, Folder>([
  [2, { id: 2, name: 'Keller' }],
  [3, { id: 3, name: 'Mélanie Meyer' }],
]);

describe('paid documents', () => {
  it('offers the years of payment, the current one always', () => {
    expect(paidYears(docs, 2027)).toEqual([2027, 2026, 2025]);
  });

  it('lists the invoices and requests paid in the year, the last paid first, with what was written off', () => {
    const rows = paidRows(docs, folders, 2026, '');
    expect(rows.map((r) => r.reference)).toEqual(['F-2', 'P-7', 'F-1']);
    expect(rows.map((r) => r.element)).toEqual(['f2', 'p7', 'f1']);
    expect(rows[0].writtenOff).toBe(81);
    expect(rows[1].writtenOff).toBe(0);
    expect(rows[1].doc.payments).toBe(2);
  });

  it('shows one kind of document only', () => {
    expect(paidRows(docs, folders, 2026, '', 'invoice').map((r) => r.reference)).toEqual(['F-2', 'F-1']);
    expect(paidRows(docs, folders, 2026, '', 'request').map((r) => r.reference)).toEqual(['P-7']);
  });

  it('finds by reference or folder name, accents and case ignored', () => {
    expect(paidRows(docs, folders, 2026, 'melanie').map((r) => r.reference)).toEqual(['F-2']);
    expect(paidRows(docs, folders, 2026, 'f-1').map((r) => r.reference)).toEqual(['F-1']);
    expect(paidRows(docs, folders, 2026, 'p-7').map((r) => r.reference)).toEqual(['P-7']);
  });

  it('adds up the year', () => {
    expect(paidTotals(paidRows(docs, folders, 2026, '', 'invoice'))).toEqual({ count: 2, amount: 1513.4, received: 1432.4, writtenOff: 81 });
    expect(paidTotals(paidRows(docs, folders, 2026, ''))).toEqual({ count: 3, amount: 2013.4, received: 1932.4, writtenOff: 81 });
  });
});
