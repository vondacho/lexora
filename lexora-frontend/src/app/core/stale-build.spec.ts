import { NavigationError } from '@angular/router';
import { isMissingCode, reloadOnStaleBuild } from './stale-build';

const failed = (url: string, message: string) => new NavigationError(1, url, new TypeError(message));

describe('reload on a stale build', () => {
  beforeEach(() => sessionStorage.clear());

  it('recognises the browsers’ messages for missing code', () => {
    expect(isMissingCode(new TypeError('Failed to fetch dynamically imported module: http://x/chunk-ABC.js'))).toBe(true);
    expect(isMissingCode(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isMissingCode(new Error('Something else'))).toBe(false);
  });

  it('reloads the address once, then lets a second failure through', () => {
    const reload = vi.fn();
    reloadOnStaleBuild(failed('/syntheses', 'Failed to fetch dynamically imported module: /chunk-X.js'), reload);
    expect(reload).toHaveBeenCalledWith('/syntheses');
    reloadOnStaleBuild(failed('/syntheses', 'Failed to fetch dynamically imported module: /chunk-X.js'), reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('leaves other navigation errors alone', () => {
    const reload = vi.fn();
    reloadOnStaleBuild(failed('/modeles', 'Cannot read properties of undefined'), reload);
    expect(reload).not.toHaveBeenCalled();
  });
});
