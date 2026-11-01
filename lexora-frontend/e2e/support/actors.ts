import { type Actor, type Cast, TakeNotes } from '@serenity-js/core';
import { BrowseTheWebWithPlaywright } from '@serenity-js/playwright';
import { CallAnApi } from '@serenity-js/rest';
import { baseURL } from './application';
import { scenePage } from './browser';

/**
 * The people of the scenarios. Each one browses the scenario's tab, may call the API to prepare data, and keeps
 * notes of what the scenario learns (amounts, references, tokens).
 */
export class Office implements Cast {
  prepare(actor: Actor): Actor {
    return actor.whoCan(
      BrowseTheWebWithPlaywright.usingPage(scenePage(), { defaultNavigationTimeout: 30_000, defaultTimeout: 7_000 }),
      CallAnApi.using({ baseURL, validateStatus: () => true }),
      TakeNotes.usingAnEmptyNotepad(),
    );
  }
}

/** The demo user of the H2 profile, who has every grant. */
export const DEMO = { username: 'demo', password: 'demo' };
