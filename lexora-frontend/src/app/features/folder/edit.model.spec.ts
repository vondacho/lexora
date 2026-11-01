import { firstSharePercent, invoiceTotals, sessionCents } from './edit.model';

describe('editing a document', () => {
  it('recomputes an invoice as the API does', () => {
    // 400 − 12.33 (→ 12.35) = 387.65; VAT 8.1 % = 31.3997 → 31.30 (truncated); − 100 advances
    expect(invoiceTotals(400, 12.33, 8.1, 100)).toEqual({ discountCents: 1235, taxCents: 3130, netCents: 31895 });
    expect(invoiceTotals(400, 0, 0, 0).netCents).toBe(40000);
  });

  it('starts the split where the shares stand', () => {
    expect(firstSharePercent([{ amount: 300 }, { amount: 100 }])).toBe(75);
    expect(firstSharePercent([{ amount: 100 }])).toBe(50);
    expect(firstSharePercent(undefined)).toBe(50);
  });

  it('prices a session with its expenses', () => {
    expect(sessionCents(90, 200, [{ amount: 12.5 }])).toBe(31250);
    expect(sessionCents(0, 200, [])).toBe(0);
  });
});
