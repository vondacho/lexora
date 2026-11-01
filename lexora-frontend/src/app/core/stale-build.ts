import { NavigationError } from '@angular/router';

const RELOADED_KEY = 'lexora.reloadedFor';

/**
 * Each screen's code is loaded on first use, under a name that changes with each build. A tab opened before a new
 * version was deployed asks for files that no longer exist: the screen stays empty. Reload the page at that address
 * once, which brings the new version; a second failure for the same address is left to the usual error.
 */
export function reloadOnStaleBuild(error: NavigationError, reload: (url: string) => void = (url) => location.assign(url)): void {
  if (!isMissingCode(error.error)) {
    return;
  }
  const url = error.url;
  if (read() === url) {
    write(null);
    return;
  }
  write(url);
  reload(url);
}

/** The messages of Chrome, Firefox and Safari for a script module that cannot be fetched. */
export function isMissingCode(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk/i.test(
    message,
  );
}

function read(): string | null {
  try {
    return sessionStorage.getItem(RELOADED_KEY);
  } catch {
    return null;
  }
}

function write(url: string | null): void {
  try {
    if (url) {
      sessionStorage.setItem(RELOADED_KEY, url);
    } else {
      sessionStorage.removeItem(RELOADED_KEY);
    }
  } catch {
    // without storage, at most one reload per page anyway: the reload starts a new page
  }
}
