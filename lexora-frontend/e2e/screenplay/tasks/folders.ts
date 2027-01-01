import { Ensure, equals, includes, isPresent, matches, not } from '@serenity-js/assertions';
import { d, Interaction, notes, Task } from '@serenity-js/core';
import { Clear, Click, Enter, Key, Navigate, Press, Text } from '@serenity-js/web';
import { AmountShownIn, typed } from '../questions/amounts';
import type { Response } from 'playwright';
import { CurrentPath, nativePageOf } from '../questions/browser';
import { FoldersScreen } from '../ui/folders';
import { DocumentPreview, FolderScreen, InvoiceComposer, ItemDetail, ItemEditor, PaymentComposer, QuickEntry } from '../ui/folder';
import { Shell } from '../ui/shell';
import type { OfficeNotes } from './notes';

/** Opens a folder with its first client; the folder's name gets a number so that each run has its own. */
export const OpenANewFolder = {
  named: (name: string) => ({
    forClient: (firstName: string, lastName: string) => {
      const unique = `${name} ${Date.now() % 100000}`;
      return Task.where(`#actor opens a new folder ${name} for ${firstName} ${lastName}`,
        Navigate.to('/dossiers'),
        Click.on(FoldersScreen.newFolder()),
        Enter.theValue(unique).into(FoldersScreen.folderName()),
        Enter.theValue(firstName).into(FoldersScreen.clientFirstName()),
        Enter.theValue(lastName).into(FoldersScreen.clientLastName()),
        Click.on(FoldersScreen.open()),
        Ensure.eventually(CurrentPath(), matches(/^\/dossiers\/\d+$/)),
        Ensure.eventually(Text.of(Shell.title()), equals(unique)),
        notes<OfficeNotes>().set('folderName', unique),
        notes<OfficeNotes>().set('folderPath', CurrentPath()),
      );
    },
  }),
};

/** Opens an item of a folder's timeline by its key: f1 is invoice F-1, h3 session 3, p2 request P-2. */
export const OpenTheItem = (key: string, folderId: number) =>
  Task.where(`#actor opens ${key} in folder ${folderId}`,
    Navigate.to(`/dossiers/${folderId}?element=${key}`),
    Ensure.eventually(ItemDetail.heading(), isPresent()),
  );

/** Types the rate in the quick entry, in place of one of the two rates of the settings. */
export const SetTheHourlyRate = (rate: number) =>
  Task.where(`#actor sets the hourly rate to ${rate}`,
    Clear.theValueOf(QuickEntry.rate()),
    Enter.theValue(String(rate)).into(QuickEntry.rate()),
  );

/** Types the expenses in the quick entry, and leaves the field. */
export const SetTheExpenses = (amount: string) =>
  Task.where(`#actor sets the expenses to ${amount}`,
    Enter.theValue(amount).into(QuickEntry.expense()),
    Press.the(Key.Tab).in(QuickEntry.expense()),
  );

export const RecordASession = {
  of: (minutes: number) => ({
    as: (wording: string) =>
      Task.where(`#actor records a session of ${minutes} minutes`,
        Enter.theValue(String(minutes)).into(QuickEntry.minutes()),
        Enter.theValue(wording).into(QuickEntry.wording()),
        notes<OfficeNotes>().set('sessionAmount', AmountShownIn(QuickEntry.amount())),
        Click.on(QuickEntry.add()),
        Ensure.eventually(Text.of(QuickEntry.saved()), includes('ajoutée')),
      ),
  }),
};

export const IssueTheInvoice = () =>
  Task.where('#actor issues the invoice',
    Click.on(FolderScreen.button('Facturer')),
    notes<OfficeNotes>().set('invoiceAmount', AmountShownIn(InvoiceComposer.issue())),
    Click.on(InvoiceComposer.issue()),
    Ensure.eventually(FolderScreen.status('Facture émise'), isPresent()),
    Ensure.eventually(Text.of(ItemDetail.heading()), matches(/^Facture F-\d+$/)),
    notes<OfficeNotes>().set('invoiceReference', Text.of(ItemDetail.heading()).replace('Facture ', '')),
  );

/** Opens the PDF of the selected document; the server's answer is noted, the new tab closes by itself. */
export const PrintTheSelectedDocument = (button = ItemDetail.button('Ouvrir le PDF')) => {
  let answer: Promise<Response> | undefined;
  return Task.where('#actor opens the PDF of the selected document',
    Interaction.where('#actor waits for the document', async (actor) => {
      answer = (await nativePageOf(actor)).waitForResponse((r) => /\/document$/.test(r.url()));
    }),
    Click.on(button),
    Interaction.where('#actor notes what the server answered', async (actor) => {
      const response = await answer!;
      const body = await response.body();
      await notes<OfficeNotes>()
        .set('pdf', { content: (response.request().postDataJSON() as { content?: string }).content ?? '', status: response.status(), contentType: response.headers()['content-type'] ?? '', start: body.subarray(0, 5).toString() })
        .performAs(actor);
    }),
  );
};

export const PreviewTheSelectedDocument = () =>
  Task.where('#actor previews the selected document',
    Click.on(ItemDetail.button('Prévisualiser')),
    Ensure.eventually(DocumentPreview.letter(), isPresent()),
  );

/** Replaces the letter in the preview, then confirms. */
export const PrintThePreviewWith = (letter: string) =>
  Task.where(`#actor prints the preview with the letter "${letter}"`,
    Enter.theValue(letter).into(DocumentPreview.letter()),
    PrintTheSelectedDocument(DocumentPreview.generate()),
  );

export const RecordACashPayment = {
  of: (amount: string) => ({
    from: (client: string) =>
      Task.where(d`#actor records a cash payment of ${amount} from ${client}`,
        Click.on(FolderScreen.button('+ Paiement')),
        Click.on(PaymentComposer.client(client)),
        Clear.theValueOf(PaymentComposer.amount()),
        Enter.theValue(typed(amount)).into(PaymentComposer.amount()),
        Click.on(PaymentComposer.recordCash()),
        Ensure.eventually(FolderScreen.status('Paiement enregistré.'), isPresent()),
      ),
  }),
};

export const CorrectTheInvoice = {
  withADiscountOf: (amount: string) =>
    Task.where(`#actor gives a discount of ${amount} on the invoice`,
      Click.on(ItemDetail.button('Modifier')),
      Ensure.eventually(Text.of(ItemEditor.heading()), matches(/^Modifier la facture F-\d+$/)),
      notes<OfficeNotes>().set('invoiceAmount', Text.of(ItemEditor.total())),
      Enter.theValue(amount).into(ItemEditor.discount()),
      // the editor shows the new total before saving
      Ensure.eventually(Text.of(ItemEditor.total()), not(equals(notes<OfficeNotes>().get('invoiceAmount')))),
      Click.on(ItemEditor.button('Enregistrer')),
      Ensure.eventually(FolderScreen.status('Modifications enregistrées.'), isPresent()),
    ),
};

export const SettleTheDocument = () =>
  Task.where('#actor settles the document',
    Click.on(ItemDetail.button('Modifier')),
    Click.on(ItemEditor.button(/^Solder/)),
    Ensure.eventually(FolderScreen.status('Document soldé.'), isPresent()),
  );

export const ReopenTheDocument = () =>
  Task.where('#actor reopens the document',
    Click.on(ItemDetail.button('Rouvrir')),
    Click.on(ItemDetail.button('Confirmer la réouverture')),
  );
