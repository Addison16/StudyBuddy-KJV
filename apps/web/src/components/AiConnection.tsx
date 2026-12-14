import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Check, ExternalLink, KeyRound, Monitor } from 'lucide-react';
import { AI_PROVIDER_KINDS, type AiProviderKind } from '@sb/shared';
import { post } from '../lib/api';
import { useSession } from '../lib/session';
import { ErrorBox } from './ui';

type Scope = 'user' | 'server';
type Challenge = { state: string; url: string };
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

export function AiConnection({ scope, onConnected }: { scope: Scope; onConnected: () => void | Promise<void> }) {
  const { refresh } = useSession();
  const [params, setParams] = useSearchParams();
  const [method, setMethod] = useState<Method>('router');
  const [kind, setKind] = useState<AiProviderKind>('openrouter');
  const [key, setKey] = useState('');
  const [base, setBase] = useState('');
  const [challenge, setChallenge] = useState<Challenge>();
  const [code, setCode] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState('');
  const info = AI_PROVIDER_KINDS[kind];
  const shared = scope === 'server';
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
          setChallenge(await post<Challenge>('/ai/openrouter/code', { scope }));
          return;
        }
        const reply = await post<{ result: string }>('/ai/openrouter/redeem', { state: challenge.state, code: code.trim() });
        if (reply.result !== 'connected') throw new Error(codeError(reply.result));
      } else {
        await post('/ai/providers', { scope, kind, apiKey: key.trim() || undefined, baseUrl: base.trim() || undefined });
      }
      setKey('');
      setBase('');
      await onConnected();
      await refresh();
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
      <h2>{shared ? 'Add a server connection' : 'Get replies in the reader'}</h2>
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
              <p className="small">Open the link, approve with OpenRouter and return to this tab within 10 minutes. Keep the code private.</p>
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
              <a className="btn primary" href={`/api/v1/ai/openrouter/start?scope=${scope}`}>Sign in with OpenRouter</a>
              <button className="btn" disabled={busy} onClick={() => void connect()}><KeyRound aria-hidden /> {busy ? 'Preparing…' : 'Use a one-time code'}</button>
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
          {kind === 'openrouter' && <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener noreferrer" className="small">Manage OpenRouter keys ↗</a>}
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
