import { useEffect, useId, useRef, useState } from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';
import { confirmState, MIN_PASSWORD_LENGTH, PASSWORDS_DIFFER } from '@sb/shared';

/**
 * The two boxes for choosing a new password: the password and "type it again".
 * One eye button shows or hides both. The second box says straight away when it
 * stops matching, and the form will not submit until the two are the same.
 */
export function NewPasswordFields({
  password, again, onPassword, onAgain,
  label = 'Password', againLabel = 'Type it again',
  hint = `At least ${MIN_PASSWORD_LENGTH} characters. A short sentence works well.`,
  autoFocus,
}: {
  password: string;
  again: string;
  onPassword: (v: string) => void;
  onAgain: (v: string) => void;
  label?: string;
  againLabel?: string;
  hint?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  // After a submit is stopped, also flag a second box that is only half typed.
  const [tried, setTried] = useState(false);
  const againRef = useRef<HTMLInputElement>(null);
  const state = confirmState(password, again);
  const differ = password !== again;
  const warn = state === 'mismatch' || (tried && differ);

  // The browser's own form check stops the submit and moves focus to this box.
  useEffect(() => {
    againRef.current?.setCustomValidity(differ && again ? PASSWORDS_DIFFER : '');
  }, [differ, again]);

  const type = shown ? 'text' : 'password';
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-pw`}>{label}</label>
        <div className="pw-box">
          <input
            id={`${id}-pw`} className="input" type={type} value={password}
            onChange={(e) => onPassword(e.target.value)}
            required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password"
            autoCapitalize="off" autoCorrect="off" spellCheck={false}
            autoFocus={autoFocus} aria-describedby={hint ? `${id}-hint` : undefined}
          />
          <button
            type="button" className="pw-eye" onClick={() => setShown(!shown)}
            aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'} title={shown ? 'Hide password' : 'Show password'}
          >
            {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </button>
        </div>
        {hint && <small id={`${id}-hint`}>{hint}</small>}
      </div>
      <div className="field">
        <label htmlFor={`${id}-again`}>{againLabel}</label>
        <input
          ref={againRef} id={`${id}-again`} className="input" type={type} value={again}
          onChange={(e) => { onAgain(e.target.value); if (e.target.value === password) setTried(false); }}
          onInvalid={() => setTried(true)}
          required autoComplete="new-password"
          autoCapitalize="off" autoCorrect="off" spellCheck={false}
          aria-invalid={warn || undefined} aria-describedby={`${id}-check`}
          data-confirm-password
        />
        <small id={`${id}-check`} className={`pw-check ${warn ? 'bad' : state === 'match' ? 'good' : ''}`} aria-live="polite">
          {warn ? 'These do not match yet. Check both boxes for a typo.' : state === 'match' ? <><Check aria-hidden /> Both passwords match.</> : null}
        </small>
      </div>
    </>
  );
}
