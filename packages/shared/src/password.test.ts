import { describe, expect, it } from 'vitest';
import { confirmState, MIN_PASSWORD_LENGTH, newPasswordProblem, PASSWORDS_DIFFER, PASSWORD_TOO_SHORT } from './password';

describe('confirmState', () => {
  it('says nothing before the second box is used', () => {
    expect(confirmState('', '')).toBe('empty');
    expect(confirmState('grace and truth', '')).toBe('empty');
  });

  it('waits quietly while the second box is still on track', () => {
    expect(confirmState('grace and truth', 'g')).toBe('typing');
    expect(confirmState('grace and truth', 'grace and')).toBe('typing');
  });

  it('warns as soon as the second box goes wrong', () => {
    expect(confirmState('grace and truth', 'grase')).toBe('mismatch');
    expect(confirmState('grace and truth', 'Grace')).toBe('mismatch');
    expect(confirmState('grace', 'grace and truth')).toBe('mismatch');
    expect(confirmState('', 'x')).toBe('mismatch');
  });

  it('notices a match, and that spaces count', () => {
    expect(confirmState('grace and truth', 'grace and truth')).toBe('match');
    expect(confirmState('grace and truth ', 'grace and truth')).toBe('typing');
    expect(confirmState('grace and truth', 'grace and truth ')).toBe('mismatch');
  });
});

describe('newPasswordProblem', () => {
  it('asks for a longer password first', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(newPasswordProblem('short', 'short')).toBe(PASSWORD_TOO_SHORT);
    expect(newPasswordProblem('short', 'other')).toBe(PASSWORD_TOO_SHORT);
  });

  it('stops a typo in either box', () => {
    expect(newPasswordProblem('grace and truth', 'grace and trut')).toBe(PASSWORDS_DIFFER);
    expect(newPasswordProblem('grace and truth', '')).toBe(PASSWORDS_DIFFER);
    expect(newPasswordProblem('grace and truth', 'Grace and truth')).toBe(PASSWORDS_DIFFER);
  });

  it('lets a matching password through', () => {
    expect(newPasswordProblem('grace and truth', 'grace and truth')).toBeNull();
    expect(newPasswordProblem('12345678', '12345678')).toBeNull();
  });
});
