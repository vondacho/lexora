import { Ensure, equals } from '@serenity-js/assertions';
import { type Actor, Interaction, notes, Task } from '@serenity-js/core';
import { CallAnApi, LastResponse, PostRequest, Send } from '@serenity-js/rest';
import type { OfficeNotes } from './notes';

/**
 * Preparing data through the API, the way the web application calls it, so that a scenario can start from a
 * situation the screens would take long to build.
 */
export const LogInToTheApi = (username: string, password: string) =>
  Task.where(`#actor logs in to the API as ${username}`,
    Send.a(PostRequest.to('/api/auth/login').with({ username, password })),
    Ensure.that(LastResponse.status(), equals(200)),
    notes<OfficeNotes>().set('apiToken', LastResponse.body<{ token: string }>().token),
    Interaction.where('#actor sends the token with each call', async (actor) => {
      const token = await actor.answer(notes<OfficeNotes>().get('apiToken'));
      CallAnApi.as(actor).modifyConfig((config) => {
        config.headers.common['Authorization'] = `Bearer ${token}`;
      });
    }),
  );

/** POST to the API; the created resource's id is noted under the given name. */
export const Create = (what: string, path: string, body: object) =>
  Task.where(`#actor creates ${what}`,
    Send.a(PostRequest.to(path).with(body)),
    Ensure.that(LastResponse.status(), equals(201)),
  );

export interface Arranged {
  folderId: number;
  folderName: string;
  requestId: number;
}

/**
 * A folder for a client, with a request paid in full by an advance received with a payment slip: everything
 * the payment slips panel and the paid documents show.
 */
export async function arrangeARequestPaidWithASlip(actor: Actor, folderName: string, firstName: string, lastName: string, amount: number, slip: string): Promise<Arranged> {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Zurich' });
  const name = `${folderName} ${Date.now() % 100000}`;
  await actor.attemptsTo(Create('a folder', '/api/folders', { folder: { type: 'INVOICING', name }, firstCustomer: { firstName, lastName } }));
  const opened = await actor.answer(LastResponse.body<{ folder: { id: number }; firstCustomer: { id: number } }>());
  const folderId = opened.folder.id;
  const customerId = opened.firstCustomer.id;
  await actor.attemptsTo(Create('a request', `/api/folders/${folderId}/advance-requests`, { date: today, delayDays: 10, amount, shares: [{ customerId, amount }] }));
  const requestId = (await actor.answer(LastResponse.body<{ id: number }>())).id;
  await actor.attemptsTo(Create('a payment slip', `/api/folders/${folderId}/tickets`, { reference: slip, requestId, customerId }));
  const ticketId = (await actor.answer(LastResponse.body<{ id: number }>())).id;
  await actor.attemptsTo(Create('an advance', `/api/folders/${folderId}/advances`, { requestId, customerId, date: today, amount, ticketId }));
  await actor.attemptsTo(notes<OfficeNotes>().set('folderName', name), notes<OfficeNotes>().set('requestReference', `P-${requestId}`));
  return { folderId, folderName: name, requestId };
}
