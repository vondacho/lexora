import { Then, When } from '@cucumber/cucumber';
import { Ensure, equals, isGreaterThan, isPresent } from '@serenity-js/assertions';
import { type Activity, type Actor, actorInTheSpotlight } from '@serenity-js/core';
import { Attribute, Click, Enter, isVisible, Navigate, Text } from '@serenity-js/web';
import { CurrentPath } from '../screenplay/questions/browser';
import { Shell } from '../screenplay/ui/shell';

When('{actor} opens {string}', (actor: Actor, path: string) => actor.attemptsTo(Navigate.to(path)));

Then('the screen is titled {string}', (title: string) =>
  actorInTheSpotlight().attemptsTo(Ensure.eventually(Text.of(Shell.title()), equals(title))),
);

Then('no problem is shown', () => actorInTheSpotlight().attemptsTo(Ensure.that(Shell.problems().count(), equals(0))));

/** Follows each link of the menu in turn and checks, on the way, that it opens a screen marked as current. */
Then('every link of the menu opens its screen, marked as the current one', async () => {
  const actor = actorInTheSpotlight();
  const count = await actor.answer(Shell.menuLinks().count());
  const visits: Activity[] = [];
  for (let i = 0; i < count; i++) {
    const link = Shell.menuLinks().nth(i);
    visits.push(
      Click.on(link),
      Ensure.eventually(Shell.title(), isVisible()),
      Ensure.eventually(Attribute.called('aria-current').of(link), equals('page')),
    );
  }
  await actor.attemptsTo(Ensure.that(count, isGreaterThan(0)), ...visits);
});

When('{actor} searches for {string} and picks the first result', (actor: Actor, text: string) =>
  actor.attemptsTo(
    // the button only shows on a phone; on a desk the field is always there
    Enter.theValue(text).into(Shell.search()),
    Click.on(Shell.searchResult(text)),
    Ensure.eventually(CurrentPath(), isPresent()),
  ),
);

When('{actor} switches to English', (actor: Actor) => actor.attemptsTo(Click.on(Shell.languageToggle())));
