import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Check, ExternalLink, KeyRound, Monitor } from 'lucide-react';
import { AI_PROVIDER_KINDS, type AiProviderKind } from '@sb/shared';
import { post } from '../lib/api';
import { useSession } from '../lib/session';
import { ErrorBox } from './ui';

const keyPages: Partial<Record<AiProviderKind, string>> = {
  openrouter: 'https://openrouter.ai/settings/keys', openai: 'https://platform.openai.com/api-keys',
  anthropic: 'https://platform.claude.com/settings/keys', xai: 'https://console.x.ai/',
  google: 'https://aistudio.google.com/apikey', mistral: 'https://console.mistral.ai/',
  deepseek: 'https://platform.deepseek.com/',
};
type Scope = 'user' | 'server';
type Challenge = { state: string; url: string; expires: number };
const lifetime = 10 * 60_000;

// iOS can discard the Study Buddy page while the reader approves in Safari.
// Keep only the public challenge and its deadline in this tab, never the code.
function readChallenge(key: string): Challenge | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Challenge | null;
    if (!saved || !Number.isFinite(saved.expires) || saved.expires <= Date.now() ||
        saved.expires > Date.now() + lifetime || typeof saved.state !== 'string') return;
    const url = new URL(saved.url);
    if (url.origin === 'https://openrouter.ai' && url.pathname === '/auth' &&
        !url.username && !url.password && !url.searchParams.has('callback_url')) return saved;
  } catch { /* A reader can still finish in this tab without storage. */ }
}
type Method = 'router' | 'key' | 'local';
const results: Record<string, string> = {
  address: 'The return address needs HTTPS or localhost. Check PUBLIC_URL on your server or use a one-time code.',
  rejected: 'OpenRouter declined the code. Start again for a new code. If OpenRouter blocks sign-in, try an existing key or a local model.',
  session: 'This sign-in expired or belongs to another session. Start again in this browser.',
  cancelled: 'OpenRouter did not return a code. You can try again or connect another way.',
  validation: 'OpenRouter returned a key but the server could not verify it or load models. Check the key in OpenRouter settings.',
  unavailable: 'The study server could not finish the connection. Check that it can reach openrouter.ai over HTTPS.',
};
const codeError = (value: string) => Object.hasOwn(results, value) ? results[value] : 'OpenRouter sign-in did not finish. Try a one-time code or a key.';
const local = (id: string) => id === 'ollama' || id === 'lmstudio';

export function AiConnection({ scope, onConnected }: { scope: Scope; onConnected?: () => void | Promise<void> }) {
  const { me, refresh } = useSession();
  const [params, setParams] = useSearchParams();
  const storageKey = `sb-openrouter-${scope}-${me!.user.id}`;
  const [method, setMethod] = useState<Method>('router');
  const [kind, setKind] = useState<AiProviderKind>('openrouter');
  const [key, setKey] = useState('');
  const [base, setBase] = useState('');
  const [challenge, setChallenge] = useState<Challenge | undefined>(() =>
    params.has('openrouter') ? undefined : readChallenge(storageKey));
  const [code, setCode] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState('');
  const info = AI_PROVIDER_KINDS[kind];
  const shared = scope === 'server';
  // An installed app and the browser used for approval can have different
  // cookies. Keep the PKCE session in this app and bring back only the code.
  const standalone = matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
  const success = shared ? 'Server connection saved.' : 'Connected. Choose it in Ask.';
  const result = params.get('openrouter');
  useEffect(() => {
    if (!result) return;
    if (result === 'connected' || result === 'ok') setConfirmed(`OpenRouter connected. ${shared ? 'Check your sharing mode above.' : 'Choose it in Ask.'}`);
    else setError(new Error(codeError(result)));
    const clean = new URLSearchParams(params);
    clean.delete('openrouter');
    setParams(clean, { replace: true });
  }, [result, params, setParams, shared]);
  useEffect(() => {
    if (!confirmed) return;
    const timeout = window.setTimeout(() => setConfirmed(''), 8000);
    return () => window.clearTimeout(timeout);
  }, [confirmed]);

  useEffect(() => {
    try {
      if (challenge) sessionStorage.setItem(storageKey, JSON.stringify(challenge));
      else sessionStorage.removeItem(storageKey);
    } catch { /* Private browsing may disable session storage. */ }
    if (!challenge) return;
    const expire = () => {
      if (Date.now() < challenge.expires) return;
      setChallenge(undefined);
      setCode('');
      setError(new Error('This code expired. Start again to get a new one.'));
    };
    const timer = window.setTimeout(expire, Math.max(0, challenge.expires - Date.now()));
    document.addEventListener('visibilitychange', expire);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', expire);
    };
  }, [challenge, storageKey]);

  function select(next: Method, provider: AiProviderKind) {
    if (busy) return;
    setMethod(next);
    setConfirmed('');
    setKind(provider);
    setKey('');
    setBase('');
    setCode('');
    setChallenge(undefined);
    setError(undefined);
  }
  async function connect() {
    if (busy) return;
    setConfirmed('');
    setError(undefined);
    setBusy(true);
    try {
      if (method === 'router') {
        if (!challenge) {
          const expires = Date.now() + lifetime;
          const { state, url } = await post<Pick<Challenge, 'state' | 'url'>>('/ai/openrouter/code', { scope });
          setChallenge({ state, url, expires });
          return;
        }
        const reply = await post<{ result: string }>('/ai/openrouter/redeem', { state: challenge.state, code: code.trim() });
        if (reply.result !== 'connected') throw new Error(codeError(reply.result));
      } else {
        await post('/ai/providers', { scope, kind, apiKey: key.trim() || undefined, baseUrl: base.trim() || undefined });
      }
      setKey('');
      setBase('');
      await onConnected?.();
      await refresh();
      setError(undefined);
      setConfirmed(success);
    } catch (e) {
      setError(e);
    } finally {
      if (challenge) {
        setChallenge(undefined);
        setCode('');
      }
      setBusy(false);
    }
  }
  return (
    <div className="card stack ai-connect">
      <h2>{shared ? 'Add a server connection' : 'Other AI connections'}</h2>
      {confirmed && <p className="row small" role="status" style={{ color: 'var(--ok)' }}><Check size={18} aria-hidden /> {confirmed}</p>}
      <div className="seg" role="group" aria-label="Connection method">
        <button type="button" disabled={busy} aria-pressed={method === 'router'} onClick={() => select('router', 'openrouter')}>OpenRouter</button>
        <button type="button" disabled={busy} aria-pressed={method === 'key'} onClick={() => select('key', 'openrouter')}>API key</button>
        <button type="button" disabled={busy} aria-pressed={method === 'local'} onClick={() => select('local', 'ollama')}>Local</button>
      </div>
      {shared && <p className="tiny quiet">In shared mode, everyone on this server can use this connection.</p>}
      <ErrorBox error={error} />
      {method === 'router' ? (
        <>
          <p className="small quiet">OpenRouter uses its own account and credits. Your chat subscriptions stay separate.</p>
          {challenge ? (
            <>
              <p className="small">Approve with OpenRouter, then return here and paste the code. It expires 10 minutes after you start. Keep it private.</p>
              <a className="btn primary" href={challenge.url} target="_blank" rel="noopener noreferrer">Open OpenRouter <ExternalLink aria-hidden /></a>
              <label className="field">
                <span>One-time code</span>
                <input className="input" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={1024} value={code} onChange={(e) => setCode(e.target.value)} />
              </label>
              <button className="btn" disabled={!code.trim() || busy} onClick={() => void connect()}>{busy ? 'Checking…' : 'Finish sign-in'}</button>
              <button className="btn small ghost" disabled={busy} onClick={() => select('router', 'openrouter')}>Cancel</button>
            </>
          ) : (
            <>
              {standalone && <p className="small quiet">For this installed app, bring the one-time code back here after approval.</p>}
              {!standalone && <a className="btn primary" href={`/api/v1/ai/openrouter/start?scope=${scope}`}>Sign in with OpenRouter</a>}
              <button className={standalone ? 'btn primary' : 'btn'} disabled={busy} onClick={() => void connect()}>
                <KeyRound aria-hidden /> {busy ? 'Preparing…' : standalone ? 'Sign in with OpenRouter' : 'Use a one-time code'}
              </button>
              {standalone && <a className="btn small ghost" href={`/api/v1/ai/openrouter/start?scope=${scope}`}>Use browser redirect</a>}
              <details className="small">
                <summary>Can’t sign in from this network?</summary>
                <p>Try opening <a href="https://openrouter.ai/" target="_blank" rel="noopener noreferrer">OpenRouter</a> directly in your browser. A one-time code helps if the return to Study Buddy fails. It still requires OpenRouter sign-in.</p>
                <p>If OpenRouter itself blocks access, contact <a href="https://openrouter.ai/support" target="_blank" rel="noopener noreferrer">OpenRouter support</a>. You can also choose API key above for an existing key, or Local for Ollama or LM Studio.</p>
              </details>
            </>
          )}
        </>
      ) : (
        <>
          <label className="field">
            <span>{method === 'local' ? 'Local service' : 'API provider'}</span>
            <select disabled={busy} className="select" value={kind} onChange={(e) => select(method, e.target.value as AiProviderKind)}>
              {Object.entries(AI_PROVIDER_KINDS).filter(([id]) => local(id) === (method === 'local')).map(([id, v]) => <option key={id} value={id}>{v.label}</option>)}
            </select>
            <small>{info.note}</small>
          </label>
          {method === 'key' && keyPages[kind] && <a className="btn small" href={keyPages[kind]} target="_blank" rel="noopener noreferrer">
            Open {info.label} console <ExternalLink aria-hidden />
          </a>}
          {method === 'key' && (
            <label className="field">
              <span>API key{!info.needsKey && ' (optional)'}</span>
              <input className="input" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} />
              <small>Use a provider key. Never enter a chat password or session cookie. Keys are encrypted on this server. API usage can cost extra.</small>
            </label>
          )}
          {(!info.needsKey || !info.baseUrl) && (
            <label className="field">
              <span>Address</span>
              <input className="input" autoCapitalize="none" spellCheck={false} placeholder={info.baseUrl || 'https://'} value={base} onChange={(e) => setBase(e.target.value)} />
              {method === 'local' && <small>Use the address your study server can reach. In Docker, localhost usually points to the Study Buddy container.</small>}
            </label>
          )}
          <button className="btn primary" onClick={() => void connect()} disabled={busy || (info.needsKey && !key.trim()) || (!info.baseUrl && !base.trim())}>
            {method === 'local' && <Monitor aria-hidden />}{busy ? 'Checking…' : shared ? 'Connect on server' : 'Connect'}
          </button>
        </>
      )}
    </div>
  );
}
