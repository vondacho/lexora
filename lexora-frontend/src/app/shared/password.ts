/** Characters a new password needs at least; the API refuses fewer (PASSWORD_TOO_SHORT). */
export const PASSWORD_MIN_LENGTH = 12;

/** Long enough, counted as the API does. */
export function longEnough(password: string): boolean {
  return [...password].length >= PASSWORD_MIN_LENGTH;
}
