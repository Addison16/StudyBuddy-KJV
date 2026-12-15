import { useState } from 'react';
import { Check, MessageCircle, RotateCcw } from 'lucide-react';
import { post } from '../lib/api';
import { usePlan, usageUrl } from '../lib/plan';
import { useAsk } from '../pages/Ask';

export function PlanSettings() {
  const plan = usePlan();
  const ask = useAsk();
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState('');
  const local = location.hostname === '127.0.0.1' && location.protocol === 'http:';
  const port = local ? Number(location.port || '80') : Number(new URLSearchParams(location.search).get('chatgpt_port'));
  const ready = local || (location.protocol === 'https:' && Number.isInteger(port) && port > 0 && port <= 65535);
  const locked = busy || plan.pending;
  async function authorize(account?: string) {
    if (locked || !ready) return;
    setBusy(true);
    setWarning('');
    try {
      const reply = await post<{ url: string }>('/ai/chatgpt/start', { port, account });
      if (new URL(reply.url).origin !== 'https://auth.openai.com') throw new Error('Could not verify the sign-in link.');
      location.assign(reply.url);
    } catch (e) {
      setWarning((e as Error).message);
      setBusy(false);
    }
  }

  return <section className="card stack plan-settings">
    <div className="row">
      <span className="plan-icon"><MessageCircle size={20} aria-hidden /></span>
      <div className="grow"><h2>ChatGPT in Study Buddy</h2>
        <div className="tiny quiet">{plan.active ? 'Using ChatGPT plan' : 'Use your own ChatGPT plan'}</div></div>
      {plan.active && <Check color="var(--ok)" aria-hidden />}
    </div>
    {plan.active && <button className="btn primary" onClick={() => ask.open({app:'plan'})}>Open chat</button>}
    <p className="small quiet">Your own Study Buddy login can use your plan on your phone and computer. Eligible requests use your plan allowance or approved credits. No API key required.</p>
    {plan.accounts.map(a => <div className="plan-account" key={a.id}>
      <strong>{a.label}</strong>
      <div className="small quiet">{a.active ? 'Active on your devices' : a.enabled ? 'Connected' : a.connected ? 'Plan access needed' : 'Signed out'}</div>
      <div className="row wrap">
        {a.enabled && !a.active && <button className="btn small" disabled={locked} onClick={() => void plan.update(a.id,'select')}>Use this account</button>}
        {ready && <button className="btn small" disabled={locked} onClick={() => void authorize(a.id)}>{a.connected && !a.enabled ? 'Enable plan' : 'Reconnect'}</button>}
        {a.connected && <button className="btn small ghost" disabled={locked} onClick={() => void plan.update(a.id,'disconnect')}>Disconnect</button>}
      </div>
    </div>)}
    {(warning || plan.error) && <div className="error-box" role="alert">{warning || plan.error}</div>}
    <details key={String(ready) + String(!!plan.active)} open={!plan.active || ready && !local}>
      <summary>{plan.accounts.length ? 'Connect or add an account' : 'Connect ChatGPT once'}</summary>
      {ready ? <>
        <p className="small">Only connect to a Study Buddy server you trust. It stores your sign-in encrypted and saves your chats. Approve plan use on OpenAI’s page. You can disconnect here anytime.</p>
        <button className="btn block plan-login" disabled={locked} onClick={() => void authorize()}>Continue with ChatGPT</button>
      </> : <>
        <p className="small">Use a computer for this first step. Then return to the same Study Buddy account on your phone and tap the chat button.</p>
        <ol className="plan-steps small">
          <li>On your computer, sign in here using your server’s HTTPS address.</li>
          <li><a href="/study-buddy-connect.mjs" download="study-buddy-connect.mjs">Download the sign-in helper</a>. It needs <a href="https://nodejs.org/en/download" target="_blank" rel="noreferrer">Node.js 22 or later</a>.</li>
          <li>Open a terminal in Downloads and run <code>node study-buddy-connect.mjs</code></li>
          <li>Enter your Study Buddy address. Open the link it prints in this browser, choose <strong>Continue with ChatGPT</strong> and approve plan use. Keep the terminal open until you return.</li>
        </ol>
        <p className="small quiet">If the app runs on this computer, open it through <code>http://127.0.0.1:8080</code> using its actual port to skip the helper.</p>
        <button className="btn small" onClick={plan.reload} disabled={locked}>Check connection</button>
      </>}
    </details>
    <label className="row small"><input type="checkbox" checked={plan.visible} onChange={plan.toggle} /> Show floating chat button on this device</label>
    <div className="row wrap between">
      <button className="btn small ghost" onClick={plan.reposition}><RotateCcw size={15} aria-hidden />Reset position</button>
      <a className="small" href={usageUrl} target="_blank" rel="noreferrer">Manage usage</a>
    </div>
  </section>;
}
