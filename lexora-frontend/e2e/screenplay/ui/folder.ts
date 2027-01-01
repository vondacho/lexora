import { By, PageElement, PageElements, Text } from '@serenity-js/web';
import { equals, includes } from '@serenity-js/assertions';

/** The screen of one folder: figures, timeline with its quick entry, side panel. */
export const FolderScreen = {
  /** The value of a figure tile, by its label: « À facturer », « Dû par les clients »… */
  figure: (label: string) =>
    PageElement.located(By.css('.value'))
      .of(PageElements.located(By.css('.tile')).where(Text.of(PageElement.located(By.css('.label'))), equals(label)).first())
      .describedAs(`the figure « ${label} »`),
  button: (name: string) => PageElement.located(By.role('button', { name, exact: true })).describedAs(`the « ${name} » button`),
  /** A confirmation shown after an action: « Paiement enregistré. »… */
  status: (text: string) => PageElements.located(By.role('status')).where(Text, includes(text)).first().describedAs(`the message « ${text} »`),
};

export const QuickEntry = {
  minutes: () => PageElement.located(By.id('q-min')).describedAs('the minutes of the session'),
  wording: () => PageElement.located(By.id('q-label')).describedAs('the wording of the session'),
  rate: () => PageElement.located(By.id('q-rate')).describedAs('the hourly rate of the session'),
  expense: () => PageElement.located(By.id('q-expense')).describedAs('the expenses of the activity'),
  amount: () => PageElement.located(By.css('.quick .total')).describedAs('the amount of the session'),
  add: () => PageElement.located(By.css('.quick button[type=submit]')).describedAs('the « Ajouter » button'),
  saved: () => PageElement.located(By.css('.quick ~ .saved')).describedAs('the confirmation of the session'),
};

export const DocumentPreview = {
  letter: () => PageElement.located(By.css('lx-document-preview [role=textbox]')).describedAs('the letter of the preview'),
  statement: () => PageElement.located(By.css('lx-document-preview table')).describedAs('the honoraries of the preview'),
  generate: () => PageElement.located(By.role('button', { name: 'Générer le PDF' })).describedAs('the « Générer le PDF » button'),
};

export const InvoiceComposer = {
  issue: () => PageElement.located(By.role('button', { name: /^Émettre la facture de/ })).describedAs('the « Émettre la facture » button'),
};

export const PaymentComposer = {
  /** The client who pays, by a pattern of their name: « Martin Anne|Anne Martin ». */
  client: (names: string) =>
    PageElement.located(By.role('button', { name: new RegExp(`^(${names})`) }))
      .of(PageElement.located(By.css('lx-payment-composer')))
      .describedAs(`the client ${names}`),
  amount: () => PageElement.located(By.id('pay-amount')).describedAs('the amount received'),
  self: () => PageElement.located(By.css('lx-payment-composer')).describedAs('the payment panel'),
  recordCash: () => PageElement.located(By.role('button', { name: /^Enregistrer .* comptant$/ })).describedAs('the « Enregistrer … comptant » button'),
};

/** The detail of the selected item of the timeline, in the side panel. */
export const ItemDetail = {
  self: () => PageElement.located(By.css('lx-item-detail')).describedAs('the detail of the selected item'),
  heading: () => PageElement.located(By.css('lx-item-detail h2')).describedAs('the title of the selected item'),
  button: (name: string | RegExp) =>
    PageElement.located(By.role('button', { name, exact: typeof name === 'string' }))
      .of(PageElement.located(By.css('lx-item-detail')))
      .describedAs(`the « ${name} » button of the selected item`),
  buttons: () => PageElements.located(By.css('lx-item-detail button')).describedAs('the buttons of the selected item'),
};

export const ItemEditor = {
  heading: () => PageElement.located(By.css('lx-item-editor h2')).describedAs('the title of the editor'),
  discount: () => PageElement.located(By.id('ed-discount')).describedAs('the discount'),
  total: () => PageElement.located(By.css('lx-item-editor tr.total td:nth-child(2)')).describedAs('the new total'),
  button: (name: string | RegExp) =>
    PageElements.located(By.role('button', { name }))
      .of(PageElement.located(By.css('lx-item-editor')))
      .first()
      .describedAs(`the « ${name} » button of the editor`),
};

export const TicketsPanel = {
  toggle: () => PageElement.located(By.css('lx-tickets-panel summary')).describedAs('the « Bulletins de versement » panel'),
  numbers: () => PageElements.located(By.css('lx-tickets-panel .number')).describedAs('the slip numbers'),
  /** A payment or advance received with a slip: « encaissé le 01.11.2026 : 500.00 pour P-3 ». */
  use: (text: RegExp) => PageElement.located(By.role('button', { name: text })).of(PageElement.located(By.css('lx-tickets-panel'))).describedAs('what was received with the slip'),
};
