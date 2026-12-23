import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ChevronRight, ClipboardPaste, Copy, ExternalLink, MessageCircle, RotateCcw } from 'lucide-react';
import { post } from '../lib/api';
import { useSession } from '../lib/session';
import { manage, usePlan, usageUrl, type Account } from '../lib/plan';
import { readReturn } from '../lib/chatgptReturn';
import { useAsk } from '../pages/Ask';
import { toast } from './ui';

export function ChatPreferences() {
  const plan = usePlan();
  const ask = useAsk();
  const name = plan.active ? 'ChatGPT' : plan.personal?.label;
  return <section className="card chat-preferences">
    <label className="row">
      <span className="plan-icon"><MessageCircle size={20} aria-hidden /></span>
      <span className="grow stack tight">
        <strong>Floating chat dot</strong>
        <span className="small quiet" id="dot-hint">
          {!plan.visible ? 'Off on this device. You can still use Ask.'
            : !plan.online ? 'Hidden while offline.'
            : name ? `Opens ${name}. Drag to move it.`
            : plan.pending ? 'Checking connections…' : 'Appears after you connect a personal account or key.'}
        </span>
      </span>
      <input type="checkbox" role="switch" className="switch" aria-label="Floating chat dot" aria-describedby="dot-hint"
        checked={plan.visible} onChange={plan.toggle} />
    </label>
    {name && <div className="row wrap mt">
      <button className="btn primary grow" onClick={ask.openChat}>Open chat</button>
      {plan.visible && <button className="btn ghost small" onClick={plan.reposition}><RotateCcw aria-hidden />Reset position</button>}
    </div>}
  </section>;
}

function ComputerSetup() {
  const { reload, pending, active } = usePlan();
  const { me } = useSession();
  const [waiting, setWaiting] = useState(false);
  const [copy, setCopy] = useState('');
  const phone = /Android|iPhone|iPad|iPod/.test(navigator.userAgent) ||
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const windows = !phone && import.meta.env.VITE_WINDOWS_HELPER === 'true' && /Windows/.test(navigator.userAgent);
  useEffect(() => {
    if (!waiting || active) return;
    const timer = window.setInterval(() => { if (!document.hidden) reload(); }, 5000);
    const stop = window.setTimeout(() => setWaiting(false), 600000);
    return () => { window.clearInterval(timer); window.clearTimeout(stop); };
  }, [waiting, active, reload]);
  const link = location.origin + manage;
  const callback = location.origin + '/api/v1/ai/chatgpt/callback';
  // Only include ordinary HTTPS hostnames in copyable shell commands.
  const command = 'node study-buddy-connect.mjs' + (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(location.origin) ? ' ' + location.origin : '');
  async function copyText(value: string, label: string) {
    try { await navigator.clipboard.writeText(value); setCopy(''); toast(label + ' copied.'); }
    catch { setCopy(value); }
  }
  function copyButton(value: string, label: string) {
    return <>
      <button className="btn small" onClick={() => void copyText(value, label)}><Copy aria-hidden />Copy {label.toLowerCase()}</button>
      {copy === value && <input className="input" aria-label={label} value={value} readOnly onFocus={e => e.target.select()} />}
    </>;
  }
  async function share() {
    try { await navigator.share({ title: 'Study Buddy · Connect ChatGPT', url: link }); }
    catch (error) { if ((error as Error).name !== 'AbortError') setCopy(link); }
  }
  const manual = <ol className="plan-steps small">
    <li><a href="/study-buddy-connect.mjs" download="study-buddy-connect.mjs">Download the Node.js helper</a>. With <a href="https://nodejs.org/en/download" target="_blank" rel="noreferrer">Node.js 22+</a>, run this in Downloads
      <code>{command}</code>
      {copyButton(command, 'Command')}
    </li>
    <li>Open the link it prints for <strong>{location.hostname}</strong>. Choose <strong>Continue with ChatGPT</strong> and approve plan access. Keep the helper open until you return.</li>
  </ol>;
  return <details onToggle={e => setWaiting(e.currentTarget.open)}>
    <summary className="small">Other ways to connect</summary>
    <div className="stack mt plan-setup">
      {phone && <>
        <p className="small">Open this link on your computer and sign in to the same Study Buddy account. Once you approve with OpenAI, your chat will be ready here.</p>
        <div className="row wrap">
          {typeof navigator.share === 'function' && <button className="btn primary small" onClick={() => void share()}>Share setup link</button>}
          {copyButton(link, 'Setup link')}
        </div>
      </>}
      {windows && <>
        <p className="small">Open the Windows helper, paste your server address and press Enter. Your browser will open automatically.</p>
        <div className="row wrap">
          <a className="btn primary small" href="/study-buddy-connect.exe" download="study-buddy-connect.exe">Download for Windows</a>
          {copyButton(location.origin, 'Server address')}
        </div>
        <p className="small">Check that the browser opens <strong>{location.hostname}</strong>. Choose <strong>Continue with ChatGPT</strong> and approve. The helper closes automatically.</p>
        <p className="tiny quiet">This helper is unsigned. If Windows blocks it, use the Node.js option below.</p>
      </>}
      {phone || windows ? <details><summary className="small">Use Node.js on a computer</summary>{manual}</details> : manual}
      <div className="row wrap">
        <button className="btn small" onClick={reload} disabled={pending}>Check connection</button>
        {waiting && !active && <span className="tiny quiet" role="status">Waiting for approval…</span>}
      </div>
      {me?.user.role === 'admin' && <details>
        <summary className="small">How to enable direct sign-in on this site</summary>
        <div className="stack tight small">
          <p>OpenAI requires a public client approved for ChatGPT plan use with this HTTPS return address.</p>
          <code>{callback}</code>
          {copyButton(callback, 'Return address')}
          <p>Set <code>PUBLIC_URL</code> to <strong>{location.origin}</strong> and <code>CHATGPT_PLAN_CLIENT_ID</code> to the approved public ID, then restart Study Buddy.</p>
          <a href="https://developers.openai.com/siwc/request-client-id" target="_blank" rel="noreferrer">Check OpenAI registration requirements</a>
        </div>
      </details>}
    </div>
  </details>;
}

// The usual way in on a home server: approve in a new tab, then paste the
// address of the page that cannot open. No helper program or extra port.
const waitingKey = 'sb-chatgpt-waiting';
const waitingFor = 10 * 60_000;
type Waiting = { url: string; at: number };
function savedWaiting(): Waiting | null {
  // A phone may reload this tab while the reader is on OpenAI's page.
  try {
    const saved = JSON.parse(sessionStorage.getItem(waitingKey) ?? 'null') as Waiting | null;
    return saved && Date.now() - saved.at < waitingFor ? saved : null;
  } catch { return null; }
}
function PasteReturn({ url, onDone }: { url: string; onDone: () => void }) {
  const plan = usePlan();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const canPaste = window.isSecureContext && !!navigator.clipboard?.readText;
  async function submit(value: string) {
    setText(value);
    const result = readReturn(value);
    if (!result) {
      setProblem(value.trim() ? 'That is not the return address. It starts with 127.0.0.1 and is the address of the last page, after you approve.' : '');
      return;
    }
    setProblem('');
    await plan.finish(result);
    onDone();
  }
  async function paste() {
    try { await submit(await navigator.clipboard.readText()); }
    catch { setProblem('Your browser did not allow pasting. Press and hold in the box, then choose Paste.'); }
  }
  return <div className="stack plan-setup">
    <ol className="plan-steps">
      <li>Approve on the ChatGPT page. <a href={url} target="_blank" rel="noreferrer">Open ChatGPT <ExternalLink size={14} aria-hidden /></a> if it did not open.</li>
      <li>The last page will say it <strong>can’t be reached</strong>. That is expected. Copy its whole address.</li>
      <li>Come back here and paste it.</li>
    </ol>
    <label className="stack tight">
      <span className="small">Address of the last page</span>
      <input className="input" value={text} placeholder="127.0.0.1:1455/auth/callback?…" autoComplete="off" autoCapitalize="off" spellCheck={false}
        disabled={plan.pending} aria-invalid={!!problem} aria-describedby={problem ? 'paste-problem' : undefined}
        onChange={e => void submit(e.target.value)} />
    </label>
    {problem && <p className="small" id="paste-problem" role="alert">{problem}</p>}
    <div className="row wrap">
      {canPaste && <button className="btn primary grow" disabled={plan.pending} onClick={() => void paste()}><ClipboardPaste aria-hidden />Paste and connect</button>}
      <button className="btn ghost" disabled={plan.pending} onClick={onDone}>Cancel</button>
    </div>
  </div>;
}

export function PlanSettings() {
  const plan = usePlan();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState('');
  const [waiting, setWaiting] = useState(savedWaiting);
  function wait(next: Waiting | null) {
    try {
      if (next) sessionStorage.setItem(waitingKey, JSON.stringify(next));
      else sessionStorage.removeItem(waitingKey);
    } catch { /* The page still works until it is reloaded. */ }
    setWaiting(next);
  }
  const result = params.get('chatgpt_status');
  const local = location.hostname === '127.0.0.1' && location.protocol === 'http:';
  const port = local ? Number(location.port || '80') : Number(params.get('chatgpt_port'));
  const listener = local || (location.protocol === 'https:' && Number.isInteger(port) && port > 0 && port <= 65535);
  const web = plan.webOrigin === location.origin;
  const locked = busy || plan.pending;
  useEffect(() => {
    if (!result) return;
    if (result === 'permission') setWarning('Signed in without plan access. Choose Enable plan and approve usage if available.');
    else if (result === 'cancelled') setWarning('ChatGPT sign-in was cancelled.');
    else if (result !== 'connected') setWarning('Sign-in could not finish. Start again in the same browser and use your usual Study Buddy address.');
    const clean = new URLSearchParams(params);
    clean.delete('chatgpt_status');
    setParams(clean, { replace: true });
  }, [result, params, setParams]);

  async function authorize(account?: Account) {
    if (locked) return;
    setBusy(true);
    setWarning('');
    const useWeb = account ? account.web : web && !listener;
    const paste = !useWeb && !listener;
    // Open the tab during the tap, or the browser blocks it as a pop-up.
    const tab = paste ? window.open('about:blank', '_blank') : null;
    if (tab) tab.opener = null;
    try {
      const reply = await post<{ url: string }>('/ai/chatgpt/start', { port: useWeb ? undefined : paste ? 1455 : port, account: account?.id });
      const url = new URL(reply.url);
      if (url.origin !== 'https://auth.openai.com' || url.pathname !== '/api/accounts/authorize') {
        throw new Error('Could not verify the sign-in link.');
      }
      if (paste) {
        wait({ url: url.href, at: Date.now() });
        if (tab) tab.location.href = url.href;
        setBusy(false);
      } else location.assign(url.href);
    } catch (e) {
      tab?.close();
      setWarning((e as Error).message);
      setBusy(false);
    }
  }

  return <section className="card stack plan-settings">
    <div className="row between">
      <h2>ChatGPT</h2>
      {plan.active && <a className="small" href={usageUrl} target="_blank" rel="noreferrer">Manage usage</a>}
    </div>
    {plan.accounts.map(a => <div className="plan-account" key={a.id}>
      <strong>{a.label}</strong>
      <div className="small quiet">{!a.connected ? 'Signed out' : !a.enabled ? 'Plan access needed' : a.active ? 'Active on your devices' : 'Connected'}</div>
      <div className="row wrap">
        {a.connected && a.enabled && !a.active && <button className="btn small" disabled={locked} onClick={() => void plan.update(a.id,'select')}>Use this account</button>}
        {(!a.web || web) && <button className="btn small" disabled={locked} onClick={() => void authorize(a)}>{a.connected && !a.enabled ? 'Enable plan' : 'Reconnect'}</button>}
        {(a.connected || a.saved) && <button className="btn small ghost" disabled={locked} onClick={() => void plan.update(a.id,'disconnect')}>Disconnect</button>}
      </div>
    </div>)}
    {(warning || plan.error) && <div className="error-box" role="alert">{warning || plan.error}</div>}
    {waiting ? <PasteReturn url={waiting.url} onDone={() => wait(null)} /> :
    plan.pending && !plan.accounts.length ? <p className="small quiet" role="status">Checking ChatGPT…</p> :
      <details key={String(!!plan.active)} open={!plan.active || listener && !local}>
        <summary className="row between">{plan.active ? 'Connect another account' : 'Use your ChatGPT plan'}<ChevronRight size={18} aria-hidden /></summary>
        <div className="stack">
          <p className="small quiet">Approve plan usage with OpenAI. Your Study Buddy server saves chats and encrypts your sign-in. Only connect to a server you trust.</p>
          {!web && !listener && plan.webOrigin?.startsWith('https://')
            ? <a className="btn plan-login" href={plan.webOrigin + manage} rel="noreferrer">Open {new URL(plan.webOrigin).host} to connect</a>
            : <button className="btn plan-login" disabled={locked} onClick={() => void authorize()}>Continue with ChatGPT</button>}
          {!web && !listener && location.protocol === 'https:' && <ComputerSetup />}
        </div>
      </details>}
  </section>;
}
