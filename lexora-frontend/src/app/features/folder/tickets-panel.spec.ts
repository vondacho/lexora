import { groupedReference, slipUses } from './tickets-panel';
import { FolderData } from './timeline.model';

describe('payment slip numbers', () => {
  it('groups QR references by five digits from the right, as printed', () => {
    expect(groupedReference('210000000003139471430009017')).toBe('21 00000 00003 13947 14300 09017');
    expect(groupedReference('RF18539007547034')).toBe('RF18539007547034');
    expect(groupedReference('12345')).toBe('12345');
    expect(groupedReference(undefined)).toBe('');
  });
});

describe('what a slip was used for', () => {
  const data = {
    folder: { id: 2 },
    customers: [],
    honoraries: [],
    requests: [],
    invoices: [
      { id: 1, payments: [{ id: 10, date: '2026-03-02', amount: 100, ticketId: 5 }, { id: 11, date: '2026-03-01', amount: 50, ticketId: 6 }] },
      { id: 2, payments: [{ id: 12, date: '2026-01-15', amount: 80, ticketId: 5 }] },
    ],
    advances: [
      { id: 20, requestId: 7, date: '2026-02-01', amount: 300, ticketId: 5 },
      { id: 21, date: '2026-02-03', amount: 40, ticketId: 5 },
      { id: 22, date: '2026-02-03', amount: 40 },
    ],
  } as FolderData;

  it('lists the payments and advances received with it, oldest first, with their document', () => {
    expect(slipUses(data, 5)).toEqual([
      { key: 'fp12', date: '2026-01-15', amount: 80, document: 'F-2' },
      { key: 'a20', date: '2026-02-01', amount: 300, document: 'P-7' },
      { key: 'a21', date: '2026-02-03', amount: 40, document: null },
      { key: 'fp10', date: '2026-03-02', amount: 100, document: 'F-1' },
    ]);
    expect(slipUses(data, 9)).toEqual([]);
  });
});
