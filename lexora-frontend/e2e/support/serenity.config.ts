import { After, AfterAll, Before, BeforeAll, setDefaultTimeout } from '@cucumber/cucumber';
import { ArtifactArchiver, configure } from '@serenity-js/core';
import { ConsoleReporter } from '@serenity-js/console-reporter';
import { SerenityBDDReporter } from '@serenity-js/serenity-bdd';
import { Photographer, TakePhotosOfFailures, TakePhotosOfInteractions } from '@serenity-js/web';
import { Office } from './actors';
import { startApplication, stopApplication } from './application';
import { browserErrors, closeBrowser, closeScene, launchBrowser, openScene } from './browser';

setDefaultTimeout(30_000);

configure({
  actors: new Office(),
  crew: [
    ConsoleReporter.fromJSON({ theme: 'auto' }),
    // the results of the run, turned into the Serenity BDD report by `npm run e2e:report` (run by `npm run e2e`)
    SerenityBDDReporter.fromJSON({ specDirectory: 'e2e/features' }),
    ArtifactArchiver.storingArtifactsAt('target', 'site', 'serenity'),
    // screenshots in the report: of failures, or of every interaction with E2E_PHOTOS=all (slower)
    Photographer.whoWill(process.env['E2E_PHOTOS'] === 'all' ? TakePhotosOfInteractions : TakePhotosOfFailures),
  ],
});

BeforeAll({ timeout: 150_000 }, async () => {
  await startApplication();
  await launchBrowser();
});

AfterAll({ timeout: 30_000 }, async () => {
  await closeBrowser();
  await stopApplication();
});

Before(async () => {
  await openScene();
});

// declared before the one closing the scene, so it runs after it has been read: Cucumber runs After hooks in reverse
After(async () => {
  await closeScene();
});

After(function () {
  const errors = browserErrors();
  if (errors.length) {
    throw new Error('Errors in the browser console:\n- ' + errors.join('\n- '));
  }
});
