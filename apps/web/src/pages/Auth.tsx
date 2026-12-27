import { useMotionSettings } from '../lib/motion';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Highlighter, GraduationCap } from 'lucide-react';
import { AI_PROVIDER_KINDS, newPasswordProblem, type AiProviderKind } from '@sb/shared';
import { get, post } from '../lib/api';
import { useSession, type Me, type ServerInfo } from '../lib/session';
import { setPrefs } from '../lib/prefs';
import { ErrorBox, Logo, useTitle } from '../components/ui';
import { NewPasswordFields } from '../components/PasswordFields';

function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-card">{children}</div>
    </div>
  );
}

function Field({ label, hint, ...rest }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field">
      <span>{label}</span>
      <input className="input" {...rest} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

async function finish(signedIn: (me: Me) => void) {
  const me = await get<Me>('/auth/me');
  signedIn(me);
}

// ---------------------------------------------------------------- first-run setup

export function Setup({ server }: { server: ServerInfo }) {
  const { duration } = useMotionSettings();
  useTitle('Set up');
  const { signedIn } = useSession();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [f, setF] = useState({
    displayName: '', username: '', email: '', password: '', passwordAgain: '',
    serverName: server.serverName === 'Study Buddy' ? '' : server.serverName, welcome: '',
    joinMode: 'invite' as 'invite' | 'open' | 'approval',
    aiMode: 'off' as 'off' | 'byok' | 'shared', aiKind: 'openrouter' as AiProviderKind, aiKey: '', aiBase: '', dailyLimit: 30,
  });
  const up = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const steps = ['Your admin account', 'Name this server', 'Who can join', 'AI help'];

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (step === 0) {
      const problem = newPasswordProblem(f.password, f.passwordAgain);
      if (problem) return setError(new Error(problem));
    }
    if (step < 3) return setStep(step + 1);
    setBusy(true);
    try {
      const res = await post<{ warning?: string }>('/setup', {
        admin: { displayName: f.displayName, username: f.username, email: f.email, password: f.password },
        serverName: f.serverName || 'Study Buddy',
        welcome: f.welcome || undefined,
        joinMode: f.joinMode,
        ai: f.aiMode === 'off' ? { mode: 'off' } : {
          mode: f.aiMode, dailyLimit: f.dailyLimit,
          provider: f.aiMode === 'shared' && f.aiKind !== 'openrouter' && (f.aiKey || !AI_PROVIDER_KINDS[f.aiKind].needsKey) ? { kind: f.aiKind, apiKey: f.aiKey || undefined, baseUrl: f.aiBase || undefined } : undefined,
        },
      });
      if (res.warning) alertLater(res.warning);
      await finish(signedIn);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const kind = AI_PROVIDER_KINDS[f.aiKind];
  return (
    <AuthFrame>
      <Logo />
      <h1>Welcome to Study Buddy</h1>
      <p className="lead">Four short steps set up this server. You can change every answer later.</p>
      <div className="steps-line" aria-hidden>
        {steps.map((_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}
      </div>
      <p className="eyebrow">Step {step + 1} of 4</p>
      <form onSubmit={submit} className="stack">
        <AnimatePresence mode="wait">
          <motion.div key={step} className="stack" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: duration(0.18) }}>
            <h2>{steps[step]}</h2>
            {step === 0 && (
              <>
                <p className="quiet small">This account looks after the server: inviting people, backups and settings.</p>
                <Field label="Your name" value={f.displayName} onChange={(e) => up({ displayName: e.target.value })} required autoComplete="name" autoFocus />
                <Field label="Username" value={f.username} onChange={(e) => up({ username: e.target.value.trim() })} required minLength={3} pattern="[A-Za-z0-9._\-]+" autoComplete="username" hint="Letters, numbers, dots, dashes or underscores." />
                <Field label="Email (optional)" type="email" value={f.email} onChange={(e) => up({ email: e.target.value })} autoComplete="email" />
                <NewPasswordFields password={f.password} again={f.passwordAgain} onPassword={(v) => up({ password: v })} onAgain={(v) => up({ passwordAgain: v })} />
              </>
            )}
            {step === 1 && (
              <>
                <Field label="Server name" placeholder="For example, Grace Church Study" value={f.serverName} onChange={(e) => up({ serverName: e.target.value })} maxLength={60} autoFocus />
                <label className="field">
                  <span>Welcome message (optional)</span>
                  <textarea className="textarea" maxLength={400} value={f.welcome} onChange={(e) => up({ welcome: e.target.value })} placeholder="Shown on the sign-in screen." />
                </label>
              </>
            )}
            {step === 2 && (
              <div className="stack" role="radiogroup" aria-label="Who can join">
                {([
                  ['invite', 'By invite link', 'You send a link to each person. Recommended.'],
                  ['approval', 'Anyone can ask, you approve', 'People sign up and wait until you let them in.'],
                  ['open', 'Anyone with the address', 'Only for a private network you trust.'],
                ] as const).map(([v, t, d]) => (
                  <label key={v} className="choice">
                    <input type="radio" name="join" checked={f.joinMode === v} onChange={() => up({ joinMode: v })} />
                    <div><strong>{t}</strong><span>{d}</span></div>
                  </label>
                ))}
              </div>
            )}
            {step === 3 && (
              <>
                <p className="quiet small">AI help can explain a passage, a word or a question, always showing the verses it uses. It is off unless you turn it on.</p>
                <div className="stack" role="radiogroup" aria-label="AI help">
                  {([
                    ['off', 'Off for now', 'Nobody sees AI features. You can switch it on later.'],
                    ['byok', 'People bring their own key', 'Each person connects their own AI account in Settings.'],
                    ['shared', 'One shared key for everyone', 'You pay for use. Each person gets a daily limit.'],
                  ] as const).map(([v, t, d]) => (
                    <label key={v} className="choice">
                      <input type="radio" name="ai" checked={f.aiMode === v} onChange={() => up({ aiMode: v })} />
                      <div><strong>{t}</strong><span>{d}</span></div>
                    </label>
                  ))}
                </div>
                {f.aiMode === 'shared' && (
                  <div className="stack card">
                    <label className="field">
                      <span>AI service</span>
                      <select className="select" value={f.aiKind} onChange={(e) => up({ aiKind: e.target.value as AiProviderKind, aiBase: '' })}>
                        {Object.entries(AI_PROVIDER_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                      </select>
                      <small>{kind.note}</small>
                    </label>
                    {f.aiKind === 'openrouter' ? (
                      <p className="small quiet">OpenRouter connects with one button. After setup, open Admin, then AI, and choose Sign in with OpenRouter.</p>
                    ) : (
                      <>
                        {kind.needsKey && <Field label="API key" type="password" value={f.aiKey} onChange={(e) => up({ aiKey: e.target.value })} autoComplete="off" />}
                        {(!kind.baseUrl || !kind.needsKey) && <Field label="Address" placeholder={kind.baseUrl || 'https://'} value={f.aiBase} onChange={(e) => up({ aiBase: e.target.value })} />}
                      </>
                    )}
                    <Field label="Questions per person per day" type="number" min={1} max={1000} value={f.dailyLimit} onChange={(e) => up({ dailyLimit: Number(e.target.value) || 30 })} />
                  </div>
                )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
        <ErrorBox error={error} />
        <div className="row between mt">
          {step > 0 ? <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>Back</button> : <span />}
          <button className="btn primary" type="submit" disabled={busy}>{step < 3 ? 'Continue' : busy ? 'Setting up…' : 'Finish setup'}</button>
        </div>
      </form>
    </AuthFrame>
  );
}

function alertLater(msg: string) {
  sessionStorage.setItem('sb-setup-warning', msg);
}

// ---------------------------------------------------------------- sign in

/** "Forgot your password?": a reset link by email, on servers that send email. */
function ForgotPassword() {
  const [open, setOpen] = useState(false);
  const [login, setLogin] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  if (!open) return <p className="small mt"><button className="reflink" onClick={() => setOpen(true)}>Forgot your password?</button></p>;
  if (done) return <p className="small mt note-box" role="status">{done}</p>;
  return (
    <form
      className="stack mt forgot"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(undefined);
        try {
          setDone((await post<{ message: string }>('/auth/forgot', { login })).message);
        } catch (err) {
          setError(err);
        }
        setBusy(false);
      }}
    >
      <Field label="Your username or email" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" required autoFocus />
      <ErrorBox error={error} />
      <button className="btn block" disabled={busy || !login.trim()}>{busy ? 'Sending…' : 'Email me a reset link'}</button>
    </form>
  );
}

export function SignIn({ server }: { server: ServerInfo }) {
  useTitle('Sign in');
  const { signedIn } = useSession();
  const navigate = useNavigate();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [invite, setInvite] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await post('/auth/login', { login, password });
      await finish(signedIn);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <AuthFrame>
      <Logo />
      <h1>{server.serverName}</h1>
      <p className="lead">{server.welcome}</p>
      <form className="stack" onSubmit={submit}>
        <Field label="Username or email" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" required autoFocus />
        <Field label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        <ErrorBox error={error} />
        <button className="btn primary block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      {server.email ? <ForgotPassword /> : <p className="small quiet mt">Forgot your password? Ask the person who runs this server for a temporary password or a reset link.</p>}
      <hr />
      {server.joinMode === 'invite' ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const code = invite.trim().split('/join/').pop();
            if (code) navigate(`/join/${code}`);
          }}
        >
          <Field label="Have an invite?" placeholder="Paste the invite link or code" value={invite} onChange={(e) => setInvite(e.target.value)} />
          <button className="btn block" disabled={!invite.trim()}>Use invite</button>
        </form>
      ) : (
        <Link to="/join" className="btn block">Create an account</Link>
      )}
    </AuthFrame>
  );
}

// ---------------------------------------------------------------- a new password after an admin set a temporary one

export function NewPassword({ me }: { me: Me }) {
  useTitle('Choose a new password');
  const { signedIn, signOut } = useSession();
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = newPasswordProblem(next, again);
    if (problem) return setError(new Error(problem));
    setBusy(true);
    setError(undefined);
    try {
      await post('/me/password', { next });
      await finish(signedIn);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <AuthFrame>
      <Logo />
      <h1>Choose a new password</h1>
      <p className="lead">Welcome, {me.user.displayName}. You signed in with a temporary password from your admin. Choose your own to carry on.</p>
      <form className="stack" onSubmit={submit}>
        <input type="text" autoComplete="username" value={me.user.username} readOnly hidden />
        <NewPasswordFields label="New password" password={next} again={again} onPassword={setNext} onAgain={setAgain} autoFocus />
        <ErrorBox error={error} />
        <button className="btn primary block" disabled={busy}>{busy ? 'Saving…' : 'Save and continue'}</button>
      </form>
      <button className="btn ghost block mt" onClick={() => void signOut()}>Sign out</button>
    </AuthFrame>
  );
}

// ---------------------------------------------------------------- join

export function Join({ server }: { server: ServerInfo }) {
  useTitle('Join');
  const { code } = useParams();
  const { signedIn } = useSession();
  const [valid, setValid] = useState<boolean | null>(code ? null : server.joinMode !== 'invite');
  const [f, setF] = useState({ displayName: '', username: '', email: '', password: '' });
  const [again, setAgain] = useState('');
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (code) get<{ valid: boolean }>(`/auth/invite/${code}`).then((r) => setValid(r.valid), () => setValid(false));
  }, [code]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = newPasswordProblem(f.password, again);
    if (problem) return setError(new Error(problem));
    setBusy(true);
    setError(undefined);
    try {
      const res = await post<{ pending?: boolean }>('/auth/register', { ...f, invite: code });
      if (res.pending) {
        setPending(true);
        setBusy(false);
        return;
      }
      setPrefs({ welcomed: false }, { sync: false });
      await finish(signedIn);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  if (pending)
    return (
      <AuthFrame>
        <Logo />
        <h1>Thank you</h1>
        <p className="lead">Your account is waiting for the admin to approve it. You can sign in once they do.</p>
        <Link to="/" className="btn">Back to sign in</Link>
      </AuthFrame>
    );
  return (
    <AuthFrame>
      <Logo />
      <h1>Join {server.serverName}</h1>
      {valid === null && <p className="lead">Checking your invite…</p>}
      {valid === false && (
        <>
          <p className="lead">That invite link has expired or been used up. Ask the person who sent it for a new one.</p>
          <Link to="/" className="btn">Back to sign in</Link>
        </>
      )}
      {valid && (
        <form className="stack" onSubmit={submit}>
          <p className="lead">{server.welcome}</p>
          <Field label="Your name" value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} required autoComplete="name" autoFocus />
          <Field label="Username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.trim() })} required minLength={3} pattern="[A-Za-z0-9._\-]+" autoComplete="username" hint="Letters, numbers, dots, dashes or underscores." />
          <Field label="Email (optional)" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" />
          <NewPasswordFields password={f.password} again={again} onPassword={(v) => setF({ ...f, password: v })} onAgain={setAgain} />
          <ErrorBox error={error} />
          <button className="btn primary block" disabled={busy}>{busy ? 'Creating your account…' : 'Create account'}</button>
          <Link to="/" className="btn ghost block">I already have an account</Link>
        </form>
      )}
    </AuthFrame>
  );
}

// ---------------------------------------------------------------- reset

export function Reset() {
  useTitle('Reset password');
  const { token } = useParams();
  const { signedIn } = useSession();
  const [info, setInfo] = useState<{ valid: boolean; username: string | null } | null>(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    get<{ valid: boolean; username: string | null }>(`/auth/reset/${token}`).then(setInfo, () => setInfo({ valid: false, username: null }));
  }, [token]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = newPasswordProblem(password, again);
    if (problem) return setError(new Error(problem));
    setBusy(true);
    setError(undefined);
    try {
      await post('/auth/reset', { token, password });
      await finish(signedIn);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <AuthFrame>
      <Logo />
      <h1>Choose a new password</h1>
      {!info && <p className="lead">Checking the link…</p>}
      {info && !info.valid && (
        <>
          <p className="lead">That reset link has expired or was already used. Ask your admin for a new one.</p>
          <Link to="/" className="btn">Back to sign in</Link>
        </>
      )}
      {info?.valid && (
        <form className="stack" onSubmit={submit}>
          <p className="lead">For the account {info.username}.</p>
          <input type="text" autoComplete="username" value={info.username ?? ''} readOnly hidden />
          <NewPasswordFields label="New password" password={password} again={again} onPassword={setPassword} onAgain={setAgain} autoFocus />
          <ErrorBox error={error} />
          <button className="btn primary block" disabled={busy}>{busy ? 'Saving…' : 'Save and sign in'}</button>
        </form>
      )}
    </AuthFrame>
  );
}

// ---------------------------------------------------------------- three welcome cards

const CARDS = [
  { icon: BookOpen, title: 'Read', text: 'The whole King James Bible is on this device, even without internet. Tap a chapter name to jump anywhere.' },
  { icon: Highlighter, title: 'Mark', text: 'Tap any verse to highlight it, underline it, bookmark it or write a note. Your notes follow you to every device.' },
  { icon: GraduationCap, title: 'Study', text: 'Studies take you through the Bible a session at a time. Meet Jesus is a good first step.' },
];

export function Welcome({ onDone }: { onDone: () => void }) {
  const { duration } = useMotionSettings();
  const [i, setI] = useState(0);
  const c = CARDS[i];
  return (
    <AuthFrame>
      <AnimatePresence mode="wait">
        <motion.div key={i} className="welcome-card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: duration(0.2) }}>
          <div className="art"><c.icon aria-hidden /></div>
          <h1>{c.title}</h1>
          <p className="lead">{c.text}</p>
        </motion.div>
      </AnimatePresence>
      <div className="steps-line" aria-hidden>{CARDS.map((_, j) => <i key={j} className={j <= i ? 'on' : ''} />)}</div>
      <div className="row between">
        <button className="btn ghost" onClick={onDone}>Skip</button>
        <button className="btn primary" onClick={() => (i < CARDS.length - 1 ? setI(i + 1) : onDone())}>{i < CARDS.length - 1 ? 'Next' : 'Start reading'}</button>
      </div>
    </AuthFrame>
  );
}
