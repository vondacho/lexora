const s = (n: number) => (n > 1 ? 's' : '');
const sEn = (n: number) => (n !== 1 ? 's' : '');

export const paidFr = {
  intro: 'Factures et demandes de provision payées ou soldées, de la plus récemment payée à la plus ancienne.',
  back: '← Débiteurs & rappels',
  link: 'Documents payés →',
  year: 'Année',
  kind: 'Documents',
  kinds: { all: 'Tous', invoice: 'Factures', request: 'Provisions' },
  search: 'Rechercher',
  searchHint: 'F-12, P-7, nom ou n° du dossier',
  loading: 'Chargement des documents payés…',
  failed: 'Les documents payés n’ont pas pu être chargés.',
  none: (year: number) => `Aucun document payé en ${year}.`,
  noMatch: 'Aucun document ne correspond à la recherche.',
  count: (n: number) => `${n} document${s(n)}`,
  invoiced: 'Montant',
  received: 'Encaissé',
  writtenOff: 'Abandonné',
  writtenOffNote: 'soldé sans paiement complet',
  columns: { reference: 'Document', folder: 'Dossier', date: 'Date', amount: 'Montant', paidOn: 'Payé le', means: 'Paiements' },
  payments: (n: number, request: boolean) =>
    n === 0 ? 'soldé sans paiement' : request ? `${n} avance${s(n)}` : `${n} paiement${s(n)}`,
  settled: (amount: string) => `soldé, ${amount} abandonné`,
};

export const paidEn: typeof paidFr = {
  intro: 'Invoices and advance requests paid or settled, the most recently paid first.',
  back: '← Debtors & reminders',
  link: 'Paid documents →',
  year: 'Year',
  kind: 'Documents',
  kinds: { all: 'All', invoice: 'Invoices', request: 'Advance requests' },
  search: 'Search',
  searchHint: 'F-12, P-7, folder name or number',
  loading: 'Loading the paid documents…',
  failed: 'The paid documents could not be loaded.',
  none: (year: number) => `No document paid in ${year}.`,
  noMatch: 'No document matches the search.',
  count: (n: number) => `${n} document${sEn(n)}`,
  invoiced: 'Amount',
  received: 'Received',
  writtenOff: 'Written off',
  writtenOffNote: 'settled without full payment',
  columns: { reference: 'Document', folder: 'Folder', date: 'Date', amount: 'Amount', paidOn: 'Paid on', means: 'Payments' },
  payments: (n: number, request: boolean) =>
    n === 0 ? 'settled without payment' : request ? `${n} advance${sEn(n)}` : `${n} payment${sEn(n)}`,
  settled: (amount: string) => `settled, ${amount} written off`,
};
