const s = (n: number) => (n > 1 ? 's' : '');
const sEn = (n: number) => (n !== 1 ? 's' : '');

export const paidFr = {
  intro: 'Factures payées ou soldées, de la plus récemment payée à la plus ancienne.',
  back: '← Débiteurs & rappels',
  link: 'Documents payés →',
  year: 'Année',
  search: 'Rechercher',
  searchHint: 'F-12, nom ou n° du dossier',
  loading: 'Chargement des factures payées…',
  failed: 'Les factures payées n’ont pas pu être chargées.',
  none: (year: number) => `Aucune facture payée en ${year}.`,
  noMatch: 'Aucune facture ne correspond à la recherche.',
  count: (n: number) => `${n} facture${s(n)}`,
  invoiced: 'Facturé',
  received: 'Encaissé',
  writtenOff: 'Abandonné',
  writtenOffNote: 'soldé sans paiement complet',
  columns: { reference: 'Facture', folder: 'Dossier', date: 'Date', amount: 'Montant', paidOn: 'Payée le', means: 'Paiements' },
  payments: (n: number) => (n === 0 ? 'soldée sans paiement' : `${n} paiement${s(n)}`),
  settled: (amount: string) => `soldée, ${amount} abandonné`,
};

export const paidEn: typeof paidFr = {
  intro: 'Invoices paid or settled, the most recently paid first.',
  back: '← Debtors & reminders',
  link: 'Paid documents →',
  year: 'Year',
  search: 'Search',
  searchHint: 'F-12, folder name or number',
  loading: 'Loading the paid invoices…',
  failed: 'The paid invoices could not be loaded.',
  none: (year: number) => `No invoice paid in ${year}.`,
  noMatch: 'No invoice matches the search.',
  count: (n: number) => `${n} invoice${sEn(n)}`,
  invoiced: 'Invoiced',
  received: 'Received',
  writtenOff: 'Written off',
  writtenOffNote: 'settled without full payment',
  columns: { reference: 'Invoice', folder: 'Folder', date: 'Date', amount: 'Amount', paidOn: 'Paid on', means: 'Payments' },
  payments: (n: number) => (n === 0 ? 'settled without payment' : `${n} payment${sEn(n)}`),
  settled: (amount: string) => `settled, ${amount} written off`,
};
