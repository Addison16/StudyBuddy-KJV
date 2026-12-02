import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Copy, Download, Link2, Plus, Trash2, Check, X } from 'lucide-react';
import { AI_PROVIDER_KINDS, type AiProviderKind } from '@sb/shared';
import { del, fmtBytes, fmtDate, get, patch, post } from '../lib/api';
import { useMe, useSession, type AiProvider } from '../lib/session';
import { ErrorBox, Lines, Seg, Tabs, toast, useTitle } from '../components/ui';
import { ProviderRow } from './Settings';

type Tab = 'people' | 'invites' | 'approvals' | 'ai' | 'server' | 'storage' | 'activity';

export default function Admin() {
  useTitle('Admin');
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'people';
  useEffect(() => {
    const r = params.get('openrouter');
    if (r) toast(r === 'ok' ? 'OpenRouter is connected for everyone.' : 'OpenRouter sign-in did not finish. Please try again.');
  }, [params]);
  if (me.user.role !== 'admin') return <div className="page"><h1>Admin</h1><p className="quiet">Only admins can open this page.</p></div>;
  return (
    <div className="page wide">
      <div className="page-head"><div><h1>Admin</h1><p>Look after {me.server.serverName}: people, invites, AI, backups.</p></div></div>
      <Tabs<Tab> label="Admin" value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} items={[
        { id: 'people', label: 'People' }, { id: 'invites', label: 'Invites' }, { id: 'approvals', label: 'Approvals' }, { id: 'ai', label: 'AI' },
        { id: 'server', label: 'Server' }, { id: 'storage', label: 'Storage and backups' }, { id: 'activity', label: 'Activity' },
      ]} />
      {tab === 'people' && <People />}
      {tab === 'invites' && <Invites />}
      {tab === 'approvals' && <Approvals />}
      {tab === 'ai' && <AiAdmin />}
      {tab === 'server' && <ServerSettings />}
      {tab === 'storage' && <Storage />}
      {tab === 'activity' && <Activity />}
    </div>
  );
}

interface UserRow { id: string; username: string; email: string | null; displayName: string; role: 'admin' | 'member'; trusted: boolean; status: string; createdAt: number; lastSeenAt: number | null; storage: number; items: number }

function People() {
  const me = useMe();
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [error, setError] = useState<unknown>();
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const load = () => get<{ users: UserRow[] }>('/admin/users').then((r) => setUsers(r.users), setError);
  useEffect(() => void load(), []);
  async function change(u: UserRow, body: Partial<UserRow>) {
    try {
      await patch(`/admin/users/${u.id}`, body);
      await load();
    } catch (e) {
      setError(e);
    }
  }
  if (!users) return <Lines />;
  return (
    <div>
      <ErrorBox error={error} />
      {link && (
        <div className="note-box mb">
          Reset link for {link.name}, valid for 48 hours. Send it to them privately.
          <div className="row mt"><input className="input grow" readOnly value={link.url} onFocus={(e) => e.target.select()} /><button className="btn small" onClick={() => { void navigator.clipboard?.writeText(link.url); toast('Copied.'); }}><Copy /> Copy</button></div>
        </div>
      )}
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Person</th><th>Role</th><th>Can publish without approval</th><th>Status</th><th>Uses</th><th /></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><strong>{u.displayName}</strong><br /><span className="tiny quiet">{u.username}{u.email ? ` · ${u.email}` : ''} · joined {fmtDate(u.createdAt)}{u.lastSeenAt ? ` · seen ${fmtDate(u.lastSeenAt)}` : ''}</span></td>
                <td><select className="select" value={u.role} onChange={(e) => void change(u, { role: e.target.value as UserRow['role'] })} aria-label={`Role for ${u.displayName}`}><option value="member">Member</option><option value="admin">Admin</option></select></td>
                <td><input type="checkbox" className="switch" checked={u.trusted || u.role === 'admin'} disabled={u.role === 'admin'} onChange={(e) => void change(u, { trusted: e.target.checked })} aria-label={`${u.displayName} can publish without approval`} /></td>
                <td>
                  <select className="select" value={u.status} disabled={u.id === me.user.id} onChange={(e) => void change(u, { status: e.target.value })} aria-label={`Status for ${u.displayName}`}>
                    <option value="active">Active</option><option value="disabled">Switched off</option><option value="pending">Waiting</option>
                  </select>
                </td>
                <td className="small">{u.items} items<br /><span className="tiny quiet">{fmtBytes(u.storage)}</span></td>
                <td>
                  <div className="row">
                    <button className="btn small ghost" onClick={async () => { const r = await post<{ url: string }>(`/admin/users/${u.id}/reset-link`); setLink({ name: u.displayName, url: r.url }); }}><Link2 /> Reset link</button>
                    {u.id !== me.user.id && (
                      <button className="icon-btn" aria-label={`Delete ${u.displayName}`} onClick={async () => {
                        if (!confirm(`Delete ${u.displayName} and everything they made? This cannot be undone.`)) return;
                        try { await del(`/admin/users/${u.id}`); await load(); } catch (e) { setError(e); }
                      }}><Trash2 /></button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tiny quiet mt">A locked-out admin can run <code>reset-admin</code> on the server for a reset link. The admin guide shows how.</p>
    </div>
  );
}

interface Invite { code: string; url: string; createdAt: number; expiresAt: number | null; maxUses: number | null; uses: number; note: string | null; active: boolean }

function Invites() {
  const [list, setList] = useState<Invite[] | null>(null);
  const [note, setNote] = useState('');
  const [days, setDays] = useState<number | null>(14);
  const [maxUses, setMaxUses] = useState<number | null>(1);
  const [fresh, setFresh] = useState<string | null>(null);
  const load = () => get<{ invites: Invite[] }>('/admin/invites').then((r) => setList(r.invites));
  useEffect(() => void load(), []);
  async function create() {
    const r = await post<{ url: string }>('/admin/invites', { note: note || undefined, days, maxUses });
    setFresh(r.url);
    setNote('');
    void load();
  }
  return (
    <div className="stack">
      <div className="card stack">
        <h2>Invite someone</h2>
        <label className="field"><span>Who is it for? (only you see this)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example, Sarah, or the Tuesday group" /></label>
        <div className="row wrap">
          <div className="field"><span>Works for</span><Seg label="Works for" value={days ?? 0} onChange={(v) => setDays(v || null)} items={[{ id: 1, label: '1 day' }, { id: 14, label: '2 weeks' }, { id: 90, label: '3 months' }, { id: 0, label: 'No limit' }]} /></div>
          <div className="field"><span>Can be used</span><Seg label="Uses" value={maxUses ?? 0} onChange={(v) => setMaxUses(v || null)} items={[{ id: 1, label: 'Once' }, { id: 10, label: '10 times' }, { id: 0, label: 'Any number' }]} /></div>
        </div>
        <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => void create()}><Plus /> Create invite link</button>
        {fresh && (
          <div className="note-box">
            Send this link to them. It opens a page where they make their account.
            <div className="row mt"><input className="input grow" readOnly value={fresh} onFocus={(e) => e.target.select()} /><button className="btn small" onClick={() => { void navigator.clipboard?.writeText(fresh); toast('Copied.'); }}><Copy /> Copy</button></div>
          </div>
        )}
      </div>
      <h2 className="mt">Invite links</h2>
      {!list && <Lines />}
      {list && !list.length && <p className="quiet">No invites yet.</p>}
      <ul className="list">
        {list?.map((i) => (
          <li key={i.code} className="row" style={{ minHeight: 56 }}>
            <span className="grow">
              <strong className="small">{i.note || 'Invite'}</strong> {!i.active && <span className="badge">Used up or expired</span>}
              <br />
              <span className="tiny quiet">Made {fmtDate(i.createdAt)} · used {i.uses}{i.maxUses ? ` of ${i.maxUses}` : ''} · {i.expiresAt ? `ends ${fmtDate(i.expiresAt)}` : 'no end date'}</span>
            </span>
            <button className="btn small ghost" onClick={() => { void navigator.clipboard?.writeText(i.url); toast('Copied.'); }}><Copy /> Copy</button>
            <button className="icon-btn" aria-label="Revoke invite" onClick={async () => { await del(`/admin/invites/${i.code}`); void load(); }}><Trash2 /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Approvals() {
  const [data, setData] = useState<{ studies: { id: string; title: string; author: string; depth: number; updatedAt: number }[]; people: { id: string; username: string; displayName: string; email: string | null; createdAt: number }[] } | null>(null);
  const load = () => get<typeof data>('/admin/approvals').then(setData);
  useEffect(() => void load(), []);
  if (!data) return <Lines />;
  return (
    <div className="stack">
      <h2>People waiting to join</h2>
      {!data.people.length && <p className="quiet small">Nobody is waiting.</p>}
      <ul className="list">
        {data.people.map((p) => (
          <li key={p.id} className="row" style={{ minHeight: 56 }}>
            <span className="grow"><strong>{p.displayName}</strong><br /><span className="tiny quiet">{p.username}{p.email ? ` · ${p.email}` : ''} · asked {fmtDate(p.createdAt)}</span></span>
            <button className="btn small primary" onClick={async () => { await post(`/admin/approvals/people/${p.id}`, { approve: true }); void load(); }}><Check /> Let in</button>
            <button className="btn small ghost" onClick={async () => { await post(`/admin/approvals/people/${p.id}`, { approve: false }); void load(); }}><X /> Decline</button>
          </li>
        ))}
      </ul>
      <h2 className="mt">Studies waiting to be shared</h2>
      {!data.studies.length && <p className="quiet small">No studies are waiting.</p>}
      <ul className="list">
        {data.studies.map((s) => (
          <li key={s.id} className="row" style={{ minHeight: 56 }}>
            <span className="grow"><Link to={`/studies/${s.id}`}><strong>{s.title}</strong></Link><br /><span className="tiny quiet">By {s.author} · {fmtDate(s.updatedAt)}</span></span>
            <button className="btn small primary" onClick={async () => { await post(`/admin/approvals/studies/${s.id}`, { approve: true }); void load(); }}><Check /> Share it</button>
            <button className="btn small ghost" onClick={async () => { await post(`/admin/approvals/studies/${s.id}`, { approve: false }); void load(); }}><X /> Keep private</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface AiSettingsT { mode: 'off' | 'byok' | 'shared'; dailyLimit: number; sharedProviderId: string | null; defaultModel: string | null }

function AiAdmin() {
  const { refresh } = useSession();
  const [d, setD] = useState<{ server: AiProvider[]; settings: AiSettingsT } | null>(null);
  const [usage, setUsage] = useState<{ name: string; requests: number; tokensIn: number; tokensOut: number }[]>([]);
  const [kind, setKind] = useState<AiProviderKind>('anthropic');
  const [key, setKey] = useState('');
  const [base, setBase] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const load = () => {
    void get<{ server: AiProvider[]; settings: AiSettingsT }>('/ai/providers').then(setD);
    void get<{ usage: typeof usage }>('/admin/ai/usage').then((r) => setUsage(r.usage));
  };
  useEffect(load, []);
  async function save(ai: Partial<AiSettingsT>) {
    await patch('/admin/settings', { ai });
    load();
    await refresh();
  }
  async function add() {
    setBusy(true);
    setError(undefined);
    try {
      await post('/ai/providers', { scope: 'server', kind, apiKey: key || undefined, baseUrl: base || undefined });
      setKey('');
      load();
      await refresh();
      toast('Connected for everyone.');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  if (!d) return <Lines />;
  const k = AI_PROVIDER_KINDS[kind];
  return (
    <div className="stack">
      <div className="card stack">
        <h2>AI help on this server</h2>
        <Seg label="AI mode" value={d.settings.mode} onChange={(mode) => void save({ mode })} items={[{ id: 'off', label: 'Off' }, { id: 'byok', label: 'People bring their own key' }, { id: 'shared', label: 'One shared key' }]} />
        <p className="small quiet" style={{ margin: 0 }}>
          {d.settings.mode === 'off' ? 'Nobody sees AI features.' : d.settings.mode === 'byok' ? 'Each person connects their own AI account in Settings.' : 'Everyone uses the connection below, up to the daily limit. People can still add their own.'}
        </p>
        {d.settings.mode === 'shared' && (
          <label className="field" style={{ maxWidth: 260 }}><span>Questions per person per day</span><input className="input" type="number" min={1} max={10000} defaultValue={d.settings.dailyLimit} onBlur={(e) => void save({ dailyLimit: Number(e.target.value) || 30 })} /></label>
        )}
      </div>
      {d.settings.mode !== 'off' && (
        <>
          <h2>Shared connection</h2>
          {d.server.map((p) => <ProviderRow key={p.id} p={p} onChange={load} />)}
          {!d.server.length && <p className="quiet small">No shared connection yet.</p>}
          <div className="card stack">
            <a className="btn primary" style={{ alignSelf: 'flex-start' }} href="/api/v1/ai/openrouter/start?scope=server">Sign in with OpenRouter</a>
            <label className="field">
              <span>Or use a key from</span>
              <select className="select" value={kind} onChange={(e) => setKind(e.target.value as AiProviderKind)}>
                {Object.entries(AI_PROVIDER_KINDS).filter(([id]) => id !== 'openrouter').map(([id, v]) => <option key={id} value={id}>{v.label}</option>)}
              </select>
              <small>{k.note}</small>
            </label>
            {k.needsKey && <label className="field"><span>API key</span><input className="input" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></label>}
            {(!k.needsKey || !k.baseUrl) && <label className="field"><span>Address</span><input className="input" placeholder={k.baseUrl || 'https://'} value={base} onChange={(e) => setBase(e.target.value)} /></label>}
            <ErrorBox error={error} />
            <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={busy || (k.needsKey && !key)} onClick={() => void add()}>{busy ? 'Checking…' : 'Connect for everyone'}</button>
          </div>
        </>
      )}
      <h2 className="mt">Use in the last 30 days</h2>
      <p className="small quiet">How much each person asked, never what they asked.</p>
      {!usage.length ? <p className="quiet small">No AI use yet.</p> : (
        <table className="table"><thead><tr><th>Person</th><th>Questions</th><th>Tokens in</th><th>Tokens out</th></tr></thead>
          <tbody>{usage.map((u) => <tr key={u.name}><td>{u.name}</td><td>{u.requests}</td><td>{u.tokensIn.toLocaleString()}</td><td>{u.tokensOut.toLocaleString()}</td></tr>)}</tbody>
        </table>
      )}
    </div>
  );
}

function ServerSettings() {
  const { refresh } = useSession();
  const [s, setS] = useState<{ serverName: string; welcome: string; joinMode: 'invite' | 'open' | 'approval'; publishApproval: boolean; uploadLimitMb: number; storageMb: number } | null>(null);
  const [info, setInfo] = useState<{ secure: boolean; publicUrl: string | null } | null>(null);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    get<{ settings: NonNullable<typeof s>; secure: boolean; publicUrl: string | null }>('/admin/settings').then((r) => { setS(r.settings); setInfo(r); });
  }, []);
  if (!s) return <Lines />;
  async function save() {
    try {
      await patch('/admin/settings', s);
      await refresh();
      toast('Saved.');
    } catch (e) {
      setError(e);
    }
  }
  return (
    <div className="stack">
      {info && !info.secure && <div className="error-box">This server is reached without HTTPS. Phones will not keep the app offline or add it to the Home Screen until it is behind HTTPS. The admin guide shows a two-line Caddy setup.</div>}
      <div className="card stack">
        <label className="field"><span>Server name</span><input className="input" value={s.serverName} maxLength={60} onChange={(e) => setS({ ...s, serverName: e.target.value })} /></label>
        <label className="field"><span>Welcome message</span><textarea className="textarea" maxLength={400} value={s.welcome} onChange={(e) => setS({ ...s, welcome: e.target.value })} /></label>
        <div className="field"><span>Who can join</span><Seg label="Who can join" value={s.joinMode} onChange={(joinMode) => setS({ ...s, joinMode })} items={[{ id: 'invite', label: 'By invite' }, { id: 'approval', label: 'Ask, then approve' }, { id: 'open', label: 'Anyone' }]} /></div>
        <label className="setting"><span><span className="label">Check public studies first</span><br /><span className="hint">A member's public study waits for your approval. Trusted members skip this.</span></span><input type="checkbox" className="switch" checked={s.publishApproval} onChange={(e) => setS({ ...s, publishApproval: e.target.checked })} /></label>
        <div className="row wrap">
          <label className="field grow"><span>Largest upload (MB)</span><input className="input" type="number" min={1} max={2048} value={s.uploadLimitMb} onChange={(e) => setS({ ...s, uploadLimitMb: Number(e.target.value) })} /></label>
          <label className="field grow"><span>Storage per person (MB)</span><input className="input" type="number" min={10} value={s.storageMb} onChange={(e) => setS({ ...s, storageMb: Number(e.target.value) })} /></label>
        </div>
        <ErrorBox error={error} />
        <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => void save()}>Save</button>
      </div>
    </div>
  );
}

function Storage() {
  const [st, setSt] = useState<{ database: number; uploads: number; backups: number } | null>(null);
  const [backups, setBackups] = useState<{ name: string; size: number; createdAt: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => {
    void get<typeof st>('/admin/storage').then(setSt);
    void get<{ backups: { name: string; size: number; createdAt: number }[] }>('/admin/backups').then((r) => setBackups(r.backups));
  };
  useEffect(load, []);
  return (
    <div className="stack">
      {st && (
        <div className="cards">
          <div className="card"><p className="eyebrow">Database</p><h2>{fmtBytes(st.database)}</h2></div>
          <div className="card"><p className="eyebrow">Uploads</p><h2>{fmtBytes(st.uploads)}</h2></div>
          <div className="card"><p className="eyebrow">Backups</p><h2>{fmtBytes(st.backups)}</h2></div>
        </div>
      )}
      <div className="section-head mt"><h2>Backups</h2><button className="btn primary" disabled={busy} onClick={async () => { setBusy(true); try { await post('/admin/backups'); toast('Backup made.'); load(); } finally { setBusy(false); } }}>{busy ? 'Backing up…' : 'Back up now'}</button></div>
      <p className="small quiet">The server makes a backup every night and keeps two weeks of them. Copy them somewhere else too, such as another computer. Uploaded files live in the uploads folder of the data volume; back that up with the volume.</p>
      {!backups && <Lines />}
      <ul className="list">
        {backups?.map((b) => (
          <li key={b.name} className="row" style={{ minHeight: 52 }}>
            <span className="grow small"><strong>{b.name}</strong><br /><span className="tiny quiet">{fmtBytes(b.size)}</span></span>
            <a className="btn small ghost" href={`/api/v1/admin/backups/${encodeURIComponent(b.name)}`} download><Download /> Download</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Activity() {
  const [rows, setRows] = useState<{ id: number; at: number; actor: string | null; action: string; detail: Record<string, unknown> | null }[]>([]);
  const [more, setMore] = useState(true);
  const load = async (before?: number) => {
    const r = await get<{ entries: typeof rows }>(`/admin/audit${before ? `?before=${before}` : ''}`);
    setRows((x) => (before ? [...x, ...r.entries] : r.entries));
    setMore(r.entries.length === 100);
  };
  useEffect(() => void load(), []);
  const words = (a: string) => a.replace(/[._]/g, ' ');
  return (
    <div>
      <p className="small quiet">Changes made on this server: who did what, and when. It never records what anyone wrote.</p>
      <table className="table">
        <thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="small">{new Date(r.at).toLocaleString()}</td>
              <td className="small">{r.actor ?? 'The server'}</td>
              <td className="small">{words(r.action)}{r.detail && (r.detail as { name?: string; title?: string }).name ? `: ${(r.detail as { name: string }).name}` : (r.detail as { title?: string })?.title ? `: ${(r.detail as { title: string }).title}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {more && rows.length > 0 && <button className="btn mt" onClick={() => void load(rows[rows.length - 1].id)}>Show older</button>}
    </div>
  );
}
