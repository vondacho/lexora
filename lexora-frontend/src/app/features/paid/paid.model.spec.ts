import { Folder, Invoice } from '../../api/generated';
import { paidRows, paidTotals, paidYears } from './paid.model';

const invoices: Invoice[] = [
  { id: 1, folderId: 2, amount: 432.4, paidSum: 432.4, paidOn: '2026-03-10' },
  { id: 2, folderId: 3, amount: 1081, paidSum: 1000, paidOn: '2026-05-02' },
  { id: 3, folderId: 2, amount: 200, paidSum: 200, paidOn: '2025-12-20' },
  { id: 4, folderId: 3, amount: 50, paidSum: 0 },
];
const folders = new Map<number, Folder>([
  [2, { id: 2, name: 'Keller' }],
  [3, { id: 3, name: 'Mélanie Meyer' }],
]);

describe('paid invoices', () => {
  it('offers the years of payment, the current one always', () => {
    expect(paidYears(invoices, 2027)).toEqual([2027, 2026, 2025]);
  });

  it('lists the invoices paid in the year, the last paid first, with what was written off', () => {
    const rows = paidRows(invoices, folders, 2026, '');
    expect(rows.map((r) => r.reference)).toEqual(['F-2', 'F-1']);
    expect(rows[0].writtenOff).toBe(81);
    expect(rows[1].writtenOff).toBe(0);
  });

  it('finds by reference or folder name, accents and case ignored', () => {
    expect(paidRows(invoices, folders, 2026, 'melanie').map((r) => r.reference)).toEqual(['F-2']);
    expect(paidRows(invoices, folders, 2026, 'f-1').map((r) => r.reference)).toEqual(['F-1']);
  });

  it('adds up the year', () => {
    expect(paidTotals(paidRows(invoices, folders, 2026, ''))).toEqual({ count: 2, amount: 1513.4, received: 1432.4, writtenOff: 81 });
  });
});
