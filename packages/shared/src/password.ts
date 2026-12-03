// The rules for choosing a new password, shared by every screen where someone sets one
// (first-run admin setup, joining, a reset link, a temporary password, Settings).
// The server checks the length again in auth.ts; matching the two boxes is only a
// typing check, so it lives here on the client side.

export const MIN_PASSWORD_LENGTH = 8;

/** What the "type it again" box should say while someone is typing. */
export type ConfirmState =
  | 'empty' // nothing typed in the second box yet
  | 'typing' // so far the second box matches the start of the first: no warning yet
  | 'mismatch' // the second box has gone wrong, or is longer than the first
  | 'match'; // both boxes are the same

export function confirmState(password: string, again: string): ConfirmState {
  if (!again) return 'empty';
  if (again === password) return 'match';
  if (password.startsWith(again)) return 'typing';
  return 'mismatch';
}

export const PASSWORD_TOO_SHORT = `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`;
export const PASSWORDS_DIFFER = 'The two passwords are not the same. Type the same password in both boxes.';

/** The first problem that should stop the form, or null when the new password is fine. */
export function newPasswordProblem(password: string, again: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return PASSWORD_TOO_SHORT;
  if (password !== again) return PASSWORDS_DIFFER;
  return null;
}
