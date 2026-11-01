import { User, UserSummary } from '../../api/generated';

export type GroupKey = 'folders' | 'invoicing' | 'debtors' | 'booking' | 'reports' | 'setup' | 'admin' | 'other';

/** Where each grant (module:page) is shown; grants of the catalogue not listed go to "other". */
const GROUP_OF: Record<string, GroupKey> = {
  'invoicing:folder_search': 'folders',
  'invoicing:folder_create': 'folders',
  'invoicing:folder_display': 'folders',
  'invoicing:folder_modify': 'folders',
  'invoicing:folder_content': 'folders',
  'invoicing:folder_requests': 'folders',
  'invoicing:folder_invoices': 'folders',
  'invoicing:folder_honoraries': 'folders',
  'invoicing:customer_create': 'folders',
  'invoicing:customer_modify': 'folders',
  'invoicing:customer_display': 'folders',
  'invoicing:customer_folder': 'folders',
  'invoicing:customer_honoraries': 'folders',
  'invoicing:customer_invoices': 'folders',
  'invoicing:customer_advances': 'folders',
  'invoicing:customer_requests': 'folders',
  'invoicing:honorary_create': 'invoicing',
  'invoicing:honorary_modify': 'invoicing',
  'invoicing:invoice_create': 'invoicing',
  'invoicing:invoice_modify': 'invoicing',
  'invoicing:invoice_display': 'invoicing',
  'invoicing:request_create': 'invoicing',
  'invoicing:request_modify': 'invoicing',
  'invoicing:request_display': 'invoicing',
  'invoicing:debtors_open': 'debtors',
  'invoicing:debtors_payed': 'debtors',
  'invoicing:debtor_search': 'debtors',
  'invoicing:debtor_receipt': 'debtors',
  'invoicing:advance_receipt': 'debtors',
  'booking:payments': 'booking',
  'booking:payments_list': 'booking',
  'booking:payment_display': 'booking',
  'booking:payment_create': 'booking',
  'booking:payment_modify': 'booking',
  'booking:orders': 'booking',
  'booking:orders_list': 'booking',
  'booking:order_create': 'booking',
  'booking:order_modify': 'booking',
  'booking:tax_summary': 'reports',
  'booking:vat_payment': 'reports',
  'booking:overview': 'reports',
  'booking:statistics_search': 'reports',
  'invoicing:models': 'setup',
  'invoicing:wordings_modify': 'setup',
  'invoicing:folder_status_modify': 'setup',
  'invoicing:parameters_modify': 'setup',
  'booking:parameters_modify': 'setup',
  'admin:users': 'admin',
};

const ORDER: GroupKey[] = ['folders', 'invoicing', 'debtors', 'booking', 'reports', 'setup', 'admin', 'other'];

export const USER_ADMIN = 'admin:users';

export interface GrantRow {
  key: string;
  granted: boolean;
}

export interface GrantGroup {
  key: GroupKey;
  rows: GrantRow[];
  granted: number;
}

/** The catalogue in groups, in the order of the screens, with what the user holds. */
export function grantGroups(catalog: string[], held: string[]): GrantGroup[] {
  const holds = new Set(held);
  return ORDER.map((key) => {
    const rows = catalog.filter((g) => (GROUP_OF[g] ?? 'other') === key).map((g) => ({ key: g, granted: holds.has(g) }));
    return { key, rows, granted: rows.filter((r) => r.granted).length };
  }).filter((g) => g.rows.length > 0);
}

export function displayName(u: UserSummary | User): string {
  return [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username || '';
}

/** User names are compared as the database does, without case. */
export function sameUser(a: string | undefined | null, b: string | undefined | null): boolean {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}
