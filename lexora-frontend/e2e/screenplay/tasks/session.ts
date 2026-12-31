import { Ensure, endsWith, equals } from '@serenity-js/assertions';
import { Task } from '@serenity-js/core';
import { Click, Enter, Navigate } from '@serenity-js/web';
import { CurrentPath } from '../questions/browser';
import { LoginForm } from '../ui/login';
import { PasswordForm } from '../ui/password';
import { Shell } from '../ui/shell';

/** Logging in and out of the web application. */
export const LogIn = {
  as: (username: string, password: string) =>
    Task.where(`#actor logs in as ${username}`,
      Enter.theValue(username).into(LoginForm.username()),
      Enter.theValue(password).into(LoginForm.password()),
      Click.on(LoginForm.submit()),
    ),
  /** From the start: the login page, then the screen « À traiter ». */
  fromTheStartAs: (username: string, password: string) =>
    Task.where(`#actor logs in as ${username}`,
      Navigate.to('/connexion'),
      LogIn.as(username, password),
      Ensure.eventually(CurrentPath(), equals('/a-traiter')),
    ),
};

export const LogOut = () =>
  Task.where('#actor logs out',
    Click.on(Shell.logout()),
    Ensure.eventually(CurrentPath(), endsWith('/connexion')),
  );

export const ChangePassword = (current: string, next: string) =>
  Task.where('#actor changes the password',
    Click.on(PasswordForm.link()),
    Enter.theValue(current).into(PasswordForm.current()),
    Enter.theValue(next).into(PasswordForm.next()),
    Enter.theValue(next).into(PasswordForm.repeat()),
    Click.on(PasswordForm.submit()),
  );
