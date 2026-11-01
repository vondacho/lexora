import { CustomerShare } from '../../api/generated';
import { round5Cents, toCents, vatCents } from '../../shared/money';

export interface InvoiceTotals {
  discountCents: number;
  taxCents: number;
  /** What the clients owe: honoraries − discount + VAT − advances. */
  netCents: number;
}

/** The totals of a revised invoice, computed as the API does (discount to 5 centimes, VAT truncated to 10). */
export function invoiceTotals(honorariesSum: number | undefined, discount: number, taxRatePercent: number, advancedSum: number | undefined): InvoiceTotals {
  const discountCents = round5Cents(Math.max(0, toCents(discount)));
  const subtotal = toCents(honorariesSum) - discountCents;
  const taxCents = vatCents(subtotal, taxRatePercent || 0);
  return { discountCents, taxCents, netCents: subtotal + taxCents - toCents(advancedSum) };
}

/** Percentage of the first of two shares, to start the slider where the document stands (50 when unknown). */
export function firstSharePercent(shares: CustomerShare[] | undefined): number {
  const [a, b] = shares ?? [];
  const total = toCents(a?.amount) + toCents(b?.amount);
  return a && b && total > 0 ? Math.round((toCents(a.amount) * 100) / total) : 50;
}

/** Amount of a session: minutes × hourly rate, plus its expenses. */
export function sessionCents(minutes: number, hourlyRate: number, expenses: { amount: number }[]): number {
  return Math.round((toCents(hourlyRate) * (minutes || 0)) / 60) + expenses.reduce((sum, e) => sum + toCents(e.amount), 0);
}
