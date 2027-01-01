import { Given, Then, When } from '@cucumber/cucumber';
import { containAtLeastOneItemThat, Ensure, equals, includes, isPresent, matches, not, startsWith } from '@serenity-js/assertions';
import { type Actor, actorInTheSpotlight, notes } from '@serenity-js/core';
import { Attribute, Click, Navigate, Text } from '@serenity-js/web';
import { arrangeARequestPaidWithASlip, LogInToTheApi } from '../screenplay/tasks/api';
import { CorrectTheInvoice, IssueTheInvoice, OpenANewFolder, OpenTheItem, PreviewTheSelectedDocument, PrintThePreviewWith, PrintTheSelectedDocument, RecordACashPayment, RecordASession, ReopenTheDocument, SetTheExpenses, SetTheHourlyRate, SettleTheDocument } from '../screenplay/tasks/folders';
import type { OfficeNotes } from '../screenplay/tasks/notes';
import { CurrentPath } from '../screenplay/questions/browser';
import { DocumentPreview, FolderScreen, ItemDetail, TicketsPanel } from '../screenplay/ui/folder';
import { PaidDocuments } from '../screenplay/ui/paid';
import { DEMO } from '../support/actors';

const remember = () => notes<OfficeNotes>();

// ----- a folder from opening to the paid invoice

When('{actor} opens a new folder {string} for {word} {word}', (actor: Actor, name: string, first: string, last: string) =>
  actor.attemptsTo(OpenANewFolder.named(name).forClient(first, last)),
);

When('{actor} records a session of {int} minutes as {string}', (actor: Actor, minutes: number, wording: string) =>
  actor.attemptsTo(RecordASession.of(minutes).as(wording)),
);

When('{actor} sets the expenses to {string}', (actor: Actor, amount: string) => actor.attemptsTo(SetTheExpenses(amount)));

When('{actor} sets the hourly rate to {int}', (actor: Actor, rate: number) => actor.attemptsTo(SetTheHourlyRate(rate)));

Then("the folder has the session's amount to invoice", () =>
  actorInTheSpotlight().attemptsTo(Ensure.eventually(Text.of(FolderScreen.figure('À facturer')), includes(remember().get('sessionAmount')))),
);

Then('the folder has {string} to invoice', (amount: string) =>
  actorInTheSpotlight().attemptsTo(Ensure.eventually(Text.of(FolderScreen.figure('À facturer')), includes(amount))),
);

When('{actor} issues the invoice', (actor: Actor) => actor.attemptsTo(IssueTheInvoice()));

Then('the clients owe the invoiced amount', () =>
  actorInTheSpotlight().attemptsTo(Ensure.eventually(Text.of(FolderScreen.figure('Dû par les clients')), includes(remember().get('invoiceAmount')))),
);

Then('the clients owe {string}', (amount: string) =>
  actorInTheSpotlight().attemptsTo(Ensure.eventually(Text.of(FolderScreen.figure('Dû par les clients')), includes(amount))),
);

When('{actor} previews the invoice', (actor: Actor) => actor.attemptsTo(PreviewTheSelectedDocument()));

Then('the preview shows {string} in the honoraries', (amount: string) =>
  actorInTheSpotlight().attemptsTo(Ensure.eventually(Text.of(DocumentPreview.statement()), includes(amount))),
);

When('{actor} prints it with the letter {string}', (actor: Actor, letter: string) => actor.attemptsTo(PrintThePreviewWith(letter)));

Then('the PDF was asked with the letter {string}', (letter: string) =>
  actorInTheSpotlight().attemptsTo(Ensure.that(remember().get('pdf').content, includes(letter))),
);

When('{actor} prints the invoice', (actor: Actor) => actor.attemptsTo(PrintTheSelectedDocument()));

Then('the server answered with a PDF', () =>
  actorInTheSpotlight().attemptsTo(
    Ensure.that(remember().get('pdf').status, equals(200)),
    Ensure.that(remember().get('pdf').contentType, includes('application/pdf')),
    Ensure.that(remember().get('pdf').start, equals('%PDF-')),
  ),
);

When('{actor} records a cash payment of the invoiced amount from {word} {word}', async (actor: Actor, first: string, last: string) => {
  const amount = await actor.answer(remember().get('invoiceAmount'));
  await actor.attemptsTo(RecordACashPayment.of(amount).from(`${last} ${first}|${first} ${last}`));
});

When('{actor} looks at the paid documents', (actor: Actor) => actor.attemptsTo(Navigate.to('/debiteurs/payes')));

Then('the invoice is listed for the folder', async () => {
  const actor = actorInTheSpotlight();
  const folder = await actor.answer(remember().get('folderName'));
  await actor.attemptsTo(Ensure.eventually(Text.of(PaidDocuments.rowOf(folder)), includes(remember().get('invoiceReference'))));
});

When('{actor} opens the invoice from the paid documents', async (actor: Actor) => {
  const folder = await actor.answer(remember().get('folderName'));
  const reference = await actor.answer(remember().get('invoiceReference'));
  await actor.attemptsTo(Click.on(PaidDocuments.link(reference, folder)));
});

Then('the invoice is shown in its folder', async () => {
  const actor = actorInTheSpotlight();
  const folderPath = await actor.answer(remember().get('folderPath'));
  const reference = await actor.answer(remember().get('invoiceReference'));
  await actor.attemptsTo(
    Ensure.eventually(CurrentPath(), matches(new RegExp(`^${folderPath}\\?element=f\\d+$`))),
    Ensure.eventually(Text.of(ItemDetail.heading()), equals(`Facture ${reference}`)),
  );
});

// ----- corrections

When('{actor} opens {string} in folder {int}', (actor: Actor, key: string, folderId: number) => actor.attemptsTo(OpenTheItem(key, folderId)));

When('{actor} gives a discount of {int} on the invoice', (actor: Actor, amount: number) => actor.attemptsTo(CorrectTheInvoice.withADiscountOf(String(amount))));

Then('the selected document shows {string}', (text: string) =>
  actorInTheSpotlight().attemptsTo(Ensure.eventually(Text.of(ItemDetail.self()), includes(text))),
);

When('{actor} settles the document', (actor: Actor) => actor.attemptsTo(SettleTheDocument()));

When('{actor} reopens the document', (actor: Actor) => actor.attemptsTo(ReopenTheDocument()));

Then('the selected item cannot be modified', () =>
  actorInTheSpotlight().attemptsTo(
    Ensure.eventually(ItemDetail.heading(), isPresent()),
    Ensure.that(Text.ofAll(ItemDetail.buttons()), not(containAtLeastOneItemThat(equals('Modifier')))),
  ),
);

// ----- payment slips and paid requests

Given(
  'a folder {string} for {word} {word} with a request of {int} paid with the slip {string}',
  async (name: string, first: string, last: string, amount: number, slip: string) => {
    const actor = actorInTheSpotlight();
    await actor.attemptsTo(LogInToTheApi(DEMO.username, DEMO.password));
    const arranged = await arrangeARequestPaidWithASlip(actor, name, first, last, amount, slip);
    await actor.attemptsTo(remember().set('folderPath', `/dossiers/${arranged.folderId}`));
  },
);

When('{actor} opens the payment slips of the folder', async (actor: Actor) => {
  await actor.attemptsTo(Navigate.to(await actor.answer(remember().get('folderPath'))), Click.on(TicketsPanel.toggle()));
});

Then('the slip reads {string}', (number: string) =>
  actorInTheSpotlight().attemptsTo(Ensure.eventually(Text.ofAll(TicketsPanel.numbers()), equals([number]))),
);

Then('the slip shows {float} received for the request', async (amount: number) => {
  const actor = actorInTheSpotlight();
  const reference = await actor.answer(remember().get('requestReference'));
  await actor.attemptsTo(Ensure.eventually(TicketsPanel.use(new RegExp(`encaissé le .* : ${amount.toFixed(2)} pour ${reference}`)), isPresent()));
});

When('{actor} opens what was received with the slip', async (actor: Actor) => {
  const reference = await actor.answer(remember().get('requestReference'));
  await actor.attemptsTo(Click.on(TicketsPanel.use(new RegExp(`^encaissé le .* pour ${reference}$`))));
});

Then('the selected item is an advance', () =>
  actorInTheSpotlight().attemptsTo(Ensure.eventually(Text.of(ItemDetail.heading()), startsWith('Avance'))),
);

Then('the request is listed for the folder', async () => {
  const actor = actorInTheSpotlight();
  const folder = await actor.answer(remember().get('folderName'));
  await actor.attemptsTo(Ensure.eventually(Text.of(PaidDocuments.rowOf(folder)), includes(remember().get('requestReference'))));
});

When('{actor} shows only {string}', (actor: Actor, kind: string) =>
  actor.attemptsTo(
    Click.on(PaidDocuments.kind(kind)),
    // the rows change with the filter: reading them before would wait for one that is gone
    Ensure.eventually(Attribute.called('aria-pressed').of(PaidDocuments.kind(kind)), equals('true')),
  ),
);

Then('the folder is not listed', async () => {
  const actor = actorInTheSpotlight();
  const folder = await actor.answer(remember().get('folderName'));
  await actor.attemptsTo(Ensure.eventually(PaidDocuments.rowsOf(folder).count(), equals(0)));
});

Then("the folder's row reads {string}", async (text: string) => {
  const actor = actorInTheSpotlight();
  const folder = await actor.answer(remember().get('folderName'));
  await actor.attemptsTo(Ensure.eventually(Text.of(PaidDocuments.rowOf(folder)), includes(text)));
});

When('{actor} opens the request from the paid documents', async (actor: Actor) => {
  const folder = await actor.answer(remember().get('folderName'));
  const reference = await actor.answer(remember().get('requestReference'));
  await actor.attemptsTo(Click.on(PaidDocuments.link(reference, folder)));
});

Then('the request is shown in its folder', async () => {
  const actor = actorInTheSpotlight();
  const folderPath = await actor.answer(remember().get('folderPath'));
  const reference = await actor.answer(remember().get('requestReference'));
  await actor.attemptsTo(
    Ensure.eventually(CurrentPath(), equals(`${folderPath}?element=p${reference.slice(2)}`)),
    Ensure.eventually(Text.of(ItemDetail.heading()), includes(reference)),
  );
});
