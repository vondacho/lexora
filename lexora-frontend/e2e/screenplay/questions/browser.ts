import { type AnswersQuestions, type UsesAbilities, Question } from '@serenity-js/core';
import { BrowseTheWebWithPlaywright, type PlaywrightPage } from '@serenity-js/playwright';
import type { Page } from 'playwright';

/** Playwright's own page behind the actor's browser, for what Serenity/JS does not model: responses, storage. */
export async function nativePageOf(actor: UsesAbilities & AnswersQuestions): Promise<Page> {
  const page = (await BrowseTheWebWithPlaywright.as(actor).currentPage()) as PlaywrightPage;
  return page.nativePage();
}

/** Everything the application keeps in the browser: session and local storage. */
export const BrowserStorage = () =>
  Question.about('what the browser stores', async (actor) =>
    (await nativePageOf(actor)).evaluate(() => JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage })),
  );

/** The token of the current session, as the application stored it. */
export const SessionToken = () =>
  Question.about('the session token', async (actor) =>
    (await nativePageOf(actor)).evaluate(() => JSON.parse(sessionStorage.getItem('lexora.session') ?? '{}').token as string),
  );

/** The path of the current page with its query: /dossiers/2?element=f1. */
export const CurrentPath = () =>
  Question.about('the current path', async (actor) => {
    const url = new URL((await nativePageOf(actor)).url());
    return url.pathname + url.search;
  });
