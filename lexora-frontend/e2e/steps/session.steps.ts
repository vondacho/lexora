import { Given, Then, When } from '@cucumber/cucumber';
import { Ensure, equals, isPresent, not, includes, matches } from '@serenity-js/assertions';
import { type Actor, actorInTheSpotlight, notes, Wait } from '@serenity-js/core';
import { GetRequest, LastResponse, PostRequest, Send } from '@serenity-js/rest';
import { Click, Enter, isVisible, Navigate, Text } from '@serenity-js/web';
import { DEMO } from '../support/actors';
import { totp } from '../support/totp';
import { BrowserStorage, CurrentPath, SessionToken } from '../screenplay/questions/browser';
import { ChangePassword, LogIn, LogOut } from '../screenplay/tasks/session';
import type { OfficeNotes } from '../screenplay/tasks/notes';
import { LoginForm } from '../screenplay/ui/login';
import { PasswordForm } from '../screenplay/ui/password';
import { SecondFactorForm } from '../screenplay/ui/second-factor';
import { LogInToTheApi } from '../screenplay/tasks/api';
import { Shell } from '../screenplay/ui/shell';

Given('{actor} is logged in', (actor: Actor) => actor.attemptsTo(LogIn.fromTheStartAs(DEMO.username, DEMO.password)));

When('{actor} logs in as {string} with the password {string}', async (actor: Actor, username: string, password: string) => {
  if (!(await actor.answer(CurrentPath())).startsWith('/connexion')) {
    await actor.attemptsTo(Navigate.to('/connexion'));
  }
  await actor.attemptsTo(LogIn.as(username, password));
});

Given('{actor} has a colleague {string} with the password {string}', async (actor: Actor, username: string, password: string) => {
  await actor.attemptsTo(LogInToTheApi(DEMO.username, DEMO.password));
  const token = (await actor.answer(LastResponse.body<{ token: string }>())).token;
  await actor.attemptsTo(
    Send.a(PostRequest.to('/api/users').with({ username, password, shortcut: username.slice(0, 3) }).using({ headers: { Authorization: `Bearer ${token}` } })),
    Ensure.that(LastResponse.status(), equals(201)),
  );
});

When('{actor} changes her password from {string} to {string}', (actor: Actor, current: string, next: string) =>
  actor.attemptsTo(ChangePassword(current, next)),
);

When('{actor} sets up her authenticator app with the password {string}', async (actor: Actor, password: string) => {
  await actor.attemptsTo(
    Click.on(PasswordForm.link()),
    Enter.theValue(password).into(SecondFactorForm.password()),
    Click.on(SecondFactorForm.prepare()),
    Wait.until(SecondFactorForm.qrCode(), isVisible()),
  );
  const secret = (await actor.answer(Text.of(SecondFactorForm.secret()))).trim();
  await actor.attemptsTo(
    Enter.theValue(totp(secret)).into(SecondFactorForm.code()),
    Click.on(SecondFactorForm.enable()),
    Wait.until(SecondFactorForm.recoveryCode(), isVisible()),
    notes<OfficeNotes>().set('recoveryCode', Text.of(SecondFactorForm.recoveryCode())),
  );
});

Then('{actor} is asked for the code of her app', (actor: Actor) => actor.attemptsTo(Ensure.eventually(LoginForm.code(), isVisible())));

When('{actor} gives the code {string}', (actor: Actor, code: string) =>
  actor.attemptsTo(Enter.theValue(code).into(LoginForm.code()), Click.on(LoginForm.submit())),
);

When('{actor} gives a recovery code', (actor: Actor) =>
  actor.attemptsTo(Enter.theValue(notes<OfficeNotes>().get('recoveryCode')).into(LoginForm.code()), Click.on(LoginForm.submit())),
);

Then('{actor} is told {string}', (actor: Actor, message: string) =>
  actor.attemptsTo(Ensure.eventually(Text.of(PasswordForm.confirmation()), equals(message))),
);

When('{actor} opens {string} without being logged in', (actor: Actor, path: string) => actor.attemptsTo(Navigate.to(path)));

Then('{actor} sees the error {string}', (actor: Actor, message: string) =>
  actor.attemptsTo(Ensure.eventually(Text.of(LoginForm.error()), equals(message))),
);

Then('{actor} is on {string}', (actor: Actor, path: string) =>
  actor.attemptsTo(Ensure.eventually(CurrentPath(), matches(new RegExp(`^${path.replace(/[?]/g, '\\?')}($|\\?)`)))),
);

Then('the browser keeps a token but no password', () =>
  actorInTheSpotlight().attemptsTo(
    Ensure.that(BrowserStorage(), includes('token')),
    Ensure.that(BrowserStorage(), not(matches(/password|basic/i))),
  ),
);

When('{actor} reloads the page', (actor: Actor) => actor.attemptsTo(Navigate.reloadPage()));

Then('{actor} can log out', (actor: Actor) => actor.attemptsTo(Ensure.eventually(Shell.logout(), isVisible())));

Then('{actor} can log out with the button {string}', (actor: Actor, label: string) =>
  actor.attemptsTo(Ensure.eventually(Shell.logout(label), isVisible())),
);

Given('{actor} notes her session token', (actor: Actor) =>
  actor.attemptsTo(
    notes<OfficeNotes>().set('sessionToken', SessionToken()),
    Send.a(GetRequest.to('/api/me').using({ headers: { Authorization: bearer(actor) } })),
    Ensure.that(LastResponse.status(), equals(200)),
  ),
);

When('{actor} logs out', (actor: Actor) => actor.attemptsTo(LogOut()));

Then('the server refuses the noted token', () => {
  const actor = actorInTheSpotlight();
  return actor.attemptsTo(
    Send.a(GetRequest.to('/api/me').using({ headers: { Authorization: bearer(actor) } })),
    Ensure.that(LastResponse.status(), equals(401)),
    Ensure.that(LoginForm.username(), isPresent()),
  );
});

function bearer(actor: Actor) {
  return notes<OfficeNotes>().get('sessionToken').as((token) => `Bearer ${token}`);
}
