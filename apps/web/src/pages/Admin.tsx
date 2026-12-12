import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Copy, Download, EyeOff, KeyRound, Link2, Mail, Pencil, Plus, Trash2, Check, Undo2, UserPlus, X } from 'lucide-react';
import { AI_PROVIDER_KINDS, type AiProviderKind, type Takedown } from '@sb/shared';
import { del, fmtBytes, fmtDate, get, patch, post, put } from '../lib/api';
import { dayOf } from '@sb/shared';
import { dayLabel } from '../lib/group';
import { useMe, useSession, type AiProvider } from '../lib/session';
import { ErrorBox, Lines, ReviewBadge, Seg, Tabs, useMedia, toast, useTitle } from '../components/ui';
import { ProviderRow } from './Settings';

type Tab = 'people' | 'invites' | 'board' | 'group' | 'ai' | 'server' | 'storage' | 'activity';

export default function Admin() {
  useTitle('Admin');
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const compact = useMedia('(max-width: 940px)');
  const tab = (params.get('tab') as Tab) || 'people';
  useEffect(() => {
    const r = params.get('openrouter');
    if (r) toast(r === 'ok' ? 'OpenRouter is connected for everyone.' : 'OpenRouter sign-in did not finish. Please try again.');
  }, [params]);
  if (me.user.role !== 'admin') return <div className="page"><h1>Admin</h1><p className="quiet">Only admins can open this page.</p></div>;
  return (
    <div className="page wide">
      <div className="page-head"><div><h1>Admin</h1><p>Look after {me.server.serverName}: people, shared teaching, AI and backups.</p></div></div>
      {compact ? <label className="field mb">Administration
        <select className="input" value={tab} onChange={e => setParams({ tab: e.target.value }, { replace: true })}>
          <optgroup label="Community"><option value="people">People</option><option value="invites">Invites</option>
            <option value="board">Review board</option><option value="group">Group</option></optgroup>
          <optgroup label="Manage server"><option value="ai">AI</option><option value="server">Server</option>
            <option value="storage">Storage and backups</option><option value="activity">Activity</option></optgroup>
        </select>
      </label> : <Tabs<Tab> label="Admin"  value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} items={[
        { id: 'people', label: 'People' }, { id: 'invites', label: 'Invites' }, { id: 'board', label: 'Review board' }, { id: 'group', label: 'Group' }, { id: 'ai', label: 'AI' },
        { id: 'server', label: 'Server' }, { id: 'storage', label: 'Storage and backups' }, { id: 'activity', label: 'Activity' },
      ]} />}
      {tab === 'people' && <People />}
      {tab === 'invites' && <Invites />}
      {tab === 'board' && <Board />}
      {tab === 'group' && <GroupAdmin />}
      {tab === 'ai' && <AiAdmin />}
      {tab === 'server' && <ServerSettings />}
      {tab === 'storage' && <Storage />}
      {tab === 'activity' && <Activity />}
    </div>
  );
}

interface UserRow { id: string; username: string; email: string | null; displayName: string; role: 'admin' | 'member'; trusted: boolean; status: string; mustChangePassword: boolean; createdAt: number; lastSeenAt: number | null; storage: number; items: number }
interface Waiting { id: string; username: string; displayName: string; email: string | null; createdAt: number }

function CopyBox({ children, value }: { children: ReactNode; value: string }) {
  return (
    <div className="note-box mb">
      {children}
      <div className="row mt"><input className="input grow" readOnly value={value} onFocus={(e) => e.target.select()} /><button className="btn small" onClick={() => { void navigator.clipboard?.writeText(value); toast('Copied.'); }}><Copy /> Copy</button></div>
    </div>
  );
}

function People() {
  const me = useMe();
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [error, setError] = useState<unknown>();
  const [shown, setShown] = useState<{ kind: 'link' | 'password'; name: string; value: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const load = () => {
    void get<{ users: UserRow[] }>('/admin/users').then((r) => setUsers(r.users), setError);
    void get<{ people: Waiting[] }>('/admin/approvals').then((r) => setWaiting(r.people), setError);
  };
  useEffect(load, []);
  async function run(f: () => Promise<unknown>) {
    setError(undefined);
    try {
      await f();
      load();
    } catch (e) {
      setError(e);
    }
  }
  const change = (u: UserRow, body: Record<string, unknown>) => run(() => patch(`/admin/users/${u.id}`, body));
  async function resetPassword(u: UserRow) {
    if (!confirm(`Give ${u.displayName} a temporary password? They will be signed out everywhere and choose a new password when they next sign in.`)) return;
    await run(async () => {
      const r = await post<{ password: string }>(`/admin/users/${u.id}/password`, {});
      setShown({ kind: 'password', name: u.displayName, value: r.password });
    });
  }
  if (!users) return <Lines />;
  return (
    <div className="stack">
      <ErrorBox error={error} />
      {waiting.length > 0 && (
        <div className="card stack">
          <h2>Waiting for you to let them in</h2>
          <p className="small quiet" style={{ margin: 0 }}>They made an account and cannot sign in until you approve it.</p>
          <ul className="list">
            {waiting.map((p) => (
              <li key={p.id} className="row" style={{ minHeight: 56 }}>
                <span className="grow"><strong>{p.displayName}</strong><br /><span className="tiny quiet">{p.username}{p.email ? ` · ${p.email}` : ''} · asked {fmtDate(p.createdAt)}</span></span>
                <button className="btn small primary" onClick={() => void run(() => post(`/admin/approvals/people/${p.id}`, { approve: true }))}><Check /> Let in</button>
                <button className="btn small ghost" onClick={() => void run(() => post(`/admin/approvals/people/${p.id}`, { approve: false }))}><X /> Decline</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="row between">
        <h2>People</h2>
        {!adding && <button className="btn" onClick={() => setAdding(true)}><UserPlus /> Add a person</button>}
      </div>
      {adding && (
        <AddPerson
          onCancel={() => setAdding(false)}
          onAdded={(name, password) => {
            setAdding(false);
            setShown({ kind: 'password', name, value: password });
            load();
          }}
        />
      )}
      {shown?.kind === 'password' && (
        <CopyBox value={shown.value}>
          Temporary password for {shown.name}. Give it to them privately. They will choose their own the first time they sign in with it.
        </CopyBox>
      )}
      {shown?.kind === 'link' && <CopyBox value={shown.value}>Reset link for {shown.name}, valid for 48 hours. Send it to them privately.</CopyBox>}
      <div className="table-wrap">
        <table className="table phone-cards">
          <thead><tr><th>Person</th><th>Role</th><th>Can write answers</th><th>Account</th><th>Uses</th><th /></tr></thead>
          <tbody>
            {users.map((u) => (
              <Fragment key={u.id}>
                <tr>
                  <td>
                    <strong>{u.displayName}</strong>
                    {u.mustChangePassword && <span className="badge" style={{ marginLeft: 8 }}>New password needed</span>}
                    <br /><span className="tiny quiet">{u.username}{u.email ? ` · ${u.email}` : ''} · joined {fmtDate(u.createdAt)}{u.lastSeenAt ? ` · seen ${fmtDate(u.lastSeenAt)}` : ''}</span>
                  </td>
                  <td data-label="Role"><select className="select" value={u.role} onChange={(e) => void change(u, { role: e.target.value })} aria-label={`Role for ${u.displayName}`}><option value="member">Member</option><option value="admin">Admin</option></select></td>
                  <td data-label="Can write answers"><input type="checkbox" className="switch" checked={u.trusted || u.role === 'admin'} disabled={u.role === 'admin'} onChange={(e) => void change(u, { trusted: e.target.checked })} aria-label={`${u.displayName} can write answers`} /></td>
                  <td data-label="Account">
                    <select className="select" value={u.status} disabled={u.id === me.user.id} onChange={(e) => void change(u, { status: e.target.value })} aria-label={`Account for ${u.displayName}`}>
                      <option value="active">Active</option><option value="disabled">Switched off</option><option value="pending">Waiting for approval</option>
                    </select>
                  </td>
                  <td className="small" data-label="Uses" style={{ whiteSpace: 'nowrap' }}><span>{u.items} item{u.items === 1 ? '' : 's'}<br /><span className="tiny quiet">{fmtBytes(u.storage)}</span></span></td>
                  <td>
                    <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
                      <button className="btn small ghost" onClick={() => setEditing(editing === u.id ? null : u.id)}><Pencil /> Edit</button>
                      {u.id !== me.user.id && <button className="btn small ghost" onClick={() => void resetPassword(u)}><KeyRound /> Reset password</button>}
                      <button className="btn small ghost" onClick={() => void run(async () => { const r = await post<{ url: string }>(`/admin/users/${u.id}/reset-link`); setShown({ kind: 'link', name: u.displayName, value: r.url }); })}><Link2 /> Reset link</button>
                      {me.server.email && u.email && (
                        <button className="btn small ghost" onClick={() => void run(async () => { await post(`/admin/users/${u.id}/reset-link`, { send: true }); toast(`Reset link emailed to ${u.displayName}.`); })}><Mail /> Email reset link</button>
                      )}
                      {u.id !== me.user.id && (
                        <button className="icon-btn" aria-label={`Delete ${u.displayName}`} onClick={() => {
                          if (!confirm(`Delete ${u.displayName} and everything they made? This cannot be undone.`)) return;
                          void run(() => del(`/admin/users/${u.id}`));
                        }}><Trash2 /></button>
                      )}
                    </div>
                  </td>
                </tr>
                {editing === u.id && (
                  <tr>
                    <td colSpan={6}>
                      <EditPerson user={u} onCancel={() => setEditing(null)} onSave={(body) => void run(async () => { await patch(`/admin/users/${u.id}`, body); setEditing(null); toast('Saved.'); })} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tiny quiet">Reset password gives a temporary password that must be changed at the next sign-in. Reset link sends them to a page where they choose one. A locked-out admin can run <code>reset-admin</code> on the server; the admin guide shows how.</p>
    </div>
  );
}

function AddPerson({ onCancel, onAdded }: { onCancel: () => void; onAdded: (name: string, password: string) => void }) {
  const [f, setF] = useState({ displayName: '', username: '', email: '', role: 'member' });
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const r = await post<{ password: string }>('/admin/users', f);
      onAdded(f.displayName, r.password);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <form className="card stack" onSubmit={submit}>
      <h3>Add a person</h3>
      <p className="small quiet" style={{ margin: 0 }}>They get a temporary password to sign in with, then choose their own.</p>
      <div className="row wrap">
        <label className="field grow"><span>Name</span><input className="input" required maxLength={60} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} autoFocus /></label>
        <label className="field grow"><span>Username</span><input className="input" required minLength={3} maxLength={32} pattern="[A-Za-z0-9._\-]+" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.trim() })} /></label>
      </div>
      <div className="row wrap">
        <label className="field grow"><span>Email (optional)</span><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="field"><span>Role</span><select className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="member">Member</option><option value="admin">Admin</option></select></label>
      </div>
      <ErrorBox error={error} />
      <div className="row"><button className="btn primary" disabled={busy}><UserPlus /> Add</button><button type="button" className="btn ghost" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

function EditPerson({ user, onCancel, onSave }: { user: UserRow; onCancel: () => void; onSave: (body: { displayName: string; username: string; email: string | null }) => void }) {
  const [f, setF] = useState({ displayName: user.displayName, username: user.username, email: user.email ?? '' });
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); onSave({ ...f, email: f.email.trim() || null }); }}>
      <div className="row wrap">
        <label className="field grow"><span>Name</span><input className="input" required maxLength={60} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></label>
        <label className="field grow"><span>Username</span><input className="input" required minLength={3} maxLength={32} pattern="[A-Za-z0-9._\-]+" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.trim() })} /></label>
        <label className="field grow"><span>Email</span><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      </div>
      <div className="row"><button className="btn small primary">Save</button><button type="button" className="btn small ghost" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

interface Invite { code: string; url: string; createdAt: number; expiresAt: number | null; maxUses: number | null; uses: number; note: string | null; active: boolean }

function SendInvite({ code, onDone }: { code: string; onDone: () => void }) {
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="stack send-invite"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(undefined);
        try {
          await post(`/admin/invites/${code}/send`, { to, message: message || undefined });
          toast(`Invite emailed to ${to}.`);
          onDone();
        } catch (err) {
          setError(err);
        }
        setBusy(false);
      }}
    >
      <label className="field"><span>Email address</span><input className="input" type="email" required value={to} onChange={(e) => setTo(e.target.value)} autoFocus /></label>
      <label className="field"><span>A note from you (optional)</span><textarea className="input" rows={2} maxLength={600} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
      <ErrorBox error={error} />
      <div className="row"><button className="btn small" disabled={busy}><Mail /> {busy ? 'Sending…' : 'Send invite'}</button><button type="button" className="btn small ghost" onClick={onDone}>Cancel</button></div>
    </form>
  );
}

function Invites() {
  const me = useMe();
  const [sending, setSending] = useState<string | null>(null);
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
          <Fragment key={i.code}>
          <li className="row" style={{ minHeight: 56 }}>
            <span className="grow">
              <strong className="small">{i.note || 'Invite'}</strong> {!i.active && <span className="badge">Used up or expired</span>}
              <br />
              <span className="tiny quiet">Made {fmtDate(i.createdAt)} · used {i.uses}{i.maxUses ? ` of ${i.maxUses}` : ''} · {i.expiresAt ? `ends ${fmtDate(i.expiresAt)}` : 'no end date'}</span>
            </span>
            <button className="btn small ghost" onClick={() => { void navigator.clipboard?.writeText(i.url); toast('Copied.'); }}><Copy /> Copy</button>
            {me.server.email && i.active && <button className="btn small ghost" onClick={() => setSending(sending === i.code ? null : i.code)} aria-expanded={sending === i.code}><Mail /> Email</button>}
            <button className="icon-btn" aria-label="Revoke invite" onClick={async () => { await del(`/admin/invites/${i.code}`); void load(); }}><Trash2 /></button>
          </li>
          {sending === i.code && <li><SendInvite code={i.code} onDone={() => setSending(null)} /></li>}
          </Fragment>
        ))}
      </ul>
    </div>
  );
}

interface BoardItem { kind: 'study' | 'answer'; id: string; title: string; author: string; live: boolean; review: 'draft' | 'reviewed'; version: number | null; updatedAt: number; takedown: Takedown | null }
type BoardView = 'new' | 'live' | 'down';

/** Teaching people shared goes up straight away. Here an admin looks it over, marks it reviewed, or takes it down with a reason. */
function Board() {
  const [items, setItems] = useState<BoardItem[] | null>(null);
  const [view, setView] = useState<BoardView>('new');
  const [error, setError] = useState<unknown>();
  const load = () => get<{ items: BoardItem[] }>('/admin/board').then((r) => setItems(r.items), setError);
  useEffect(() => void load(), []);
  if (!items) return <Lines />;
  const groups: Record<BoardView, BoardItem[]> = {
    new: items.filter((i) => i.live && i.review !== 'reviewed'),
    live: items.filter((i) => i.live),
    down: items.filter((i) => !i.live),
  };
  const shown = groups[view];
  return (
    <div className="stack">
      <p className="quiet" style={{ margin: 0 }}>Studies and answers people share go up straight away. Look them over here. Mark one reviewed when it is sound, or take it down: it becomes private again, and its author gets a note with your reason.</p>
      <Seg<BoardView> label="Show" value={view} onChange={setView} items={[
        { id: 'new', label: `Needs a look (${groups.new.length})` },
        { id: 'live', label: `Everything shared (${groups.live.length})` },
        { id: 'down', label: `Taken down (${groups.down.length})` },
      ]} />
      <ErrorBox error={error} />
      {!shown.length && (
        <p className="quiet small">
          {view === 'new' ? 'Nothing new to look at. Everything shared has been reviewed.' : view === 'live' ? 'Nobody has shared a study or answer yet.' : 'Nothing has been taken down.'}
        </p>
      )}
      <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {shown.map((i) => <BoardCard key={`${i.kind}:${i.id}`} item={i} onChanged={() => void load()} onError={setError} />)}
      </ul>
    </div>
  );
}

function BoardCard({ item: i, onChanged, onError }: { item: BoardItem; onChanged: () => void; onError: (e: unknown) => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const href = i.kind === 'study' ? `/studies/${i.id}` : `/answers/${i.id}`;
  async function act(f: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await f();
      toast(done);
      onChanged();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="card stack">
      <div className="row between wrap">
        <span className="row" style={{ gap: 8 }}>
          <span className="badge">{i.kind === 'study' ? 'Study' : 'Answer'}</span>
          {i.live ? <ReviewBadge status={i.review} /> : <span className="badge down">Taken down</span>}
        </span>
        <span className="tiny quiet">By {i.author} · {i.live ? 'shared' : 'changed'} {fmtDate(i.updatedAt)}{i.version && i.version > 1 ? ` · version ${i.version}` : ''}</span>
      </div>
      <Link to={href}><strong>{i.title}</strong></Link>
      {i.takedown && (
        <p className="small" style={{ margin: 0 }}>
          {i.live ? 'Taken down before, then shared again. ' : ''}{i.takedown.by} took it down on {fmtDate(i.takedown.at)}: <em>{i.takedown.reason}</em>
        </p>
      )}
      {reason === null ? (
        <div className="row wrap">
          <Link className="btn small" to={href}>Open</Link>
          {i.live && i.review !== 'reviewed' && (
            <button className="btn small" disabled={busy} onClick={() => void act(() => post(`/review/${i.kind}/${i.id}`, { status: 'reviewed' }), 'Marked as reviewed.')}><Check /> Mark reviewed</button>
          )}
          {i.live && <button className="btn small ghost" disabled={busy} onClick={() => setReason('')}><EyeOff /> Take down</button>}
          {!i.live && <button className="btn small" disabled={busy} onClick={() => void act(() => post(`/admin/board/${i.kind}/${i.id}/restore`), 'Shared again. The author has a note.')}><Undo2 /> Put back</button>}
        </div>
      ) : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void act(() => post(`/admin/board/${i.kind}/${i.id}/takedown`, { reason }), 'Taken down. The author has a note with your reason.'); }}>
          <label className="field">
            <span>Why are you taking it down? {i.author} will see this.</span>
            <textarea className="textarea" rows={3} required minLength={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: Session 2 says we are saved by our works. Please look again at Ephesians 2:8-9." autoFocus />
          </label>
          <div className="row">
            <button className="btn small primary" disabled={busy || reason.trim().length < 3}><EyeOff /> Take down and tell {i.author}</button>
            <button type="button" className="btn small ghost" onClick={() => setReason(null)}>Cancel</button>
          </div>
        </form>
      )}
    </li>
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
  const [s, setS] = useState<{ serverName: string; welcome: string; joinMode: 'invite' | 'open' | 'approval'; uploadLimitMb: number; storageMb: number; levels?: { enabled: boolean } } | null>(null);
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
        <div className="field">
          <span>New accounts</span>
          <Seg label="New accounts" value={s.joinMode} onChange={(joinMode) => setS({ ...s, joinMode })} items={[{ id: 'open', label: 'Anyone, right away' }, { id: 'approval', label: 'Anyone, after I approve' }, { id: 'invite', label: 'Invite link only' }]} />
          <span className="hint">
            {s.joinMode === 'open' ? 'Anyone who can reach this server can make an account and use it at once.' : s.joinMode === 'approval' ? 'Anyone can ask for an account. It works once you let them in under People.' : 'Only people with an invite link can make an account.'}
            {' '}People with an invite link, and people you add under People, can always sign in straight away.
          </span>
        </div>
        <div className="field">
          <span>Levels and achievements</span>
          <label className="check">
            <input type="checkbox" className="switch" checked={s.levels?.enabled !== false} onChange={(e) => setS({ ...s, levels: { enabled: e.target.checked } })} />
            <span className="small">On for everyone on this server</span>
          </label>
          <span className="hint">Points, levels, a growing tree and seals for reading. Each person can still turn them to Quiet or Off. Turned off here, no one sees them, and reading still marks chapters read and ticks plan days.</span>
        </div>
        <div className="row wrap">
          <label className="field grow"><span>Largest upload (MB)</span><input className="input" type="number" min={1} max={2048} value={s.uploadLimitMb} onChange={(e) => setS({ ...s, uploadLimitMb: Number(e.target.value) })} /></label>
          <label className="field grow"><span>Storage per person (MB)</span><input className="input" type="number" min={10} value={s.storageMb} onChange={(e) => setS({ ...s, storageMb: Number(e.target.value) })} /></label>
        </div>
        <ErrorBox error={error} />
        <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => void save()}>Save</button>
      </div>
      <EmailCard />
    </div>
  );
}

/** Whether this server sends email, and a test. Email is set up in the server's environment, not here. */
function EmailCard() {
  const me = useMe();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  return (
    <div className="card stack">
      <h2>Email</h2>
      {me.server.email ? (
        <>
          <p className="small" style={{ margin: 0 }}>This server sends email: password reset links people ask for, invites and reset links you send, and reading reminders for people who turn them on. Nothing else.</p>
          <button className="btn small" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={async () => {
            setBusy(true);
            setError(undefined);
            try {
              const r = await post<{ to: string }>('/admin/email/test');
              toast(`Test email sent to ${r.to}.`);
            } catch (e) {
              setError(e);
            }
            setBusy(false);
          }}><Mail /> Send me a test email</button>
        </>
      ) : (
        <p className="small quiet" style={{ margin: 0 }}>Email is off. To turn it on, give the server an SMTP account in its environment: <code>SMTP_URL</code> (for example <code>smtps://user:password@smtp.example.com:465</code>), <code>SMTP_FROM</code> and <code>PUBLIC_URL</code>, then restart it. The admin guide has the steps.</p>
      )}
      <ErrorBox error={error} />
    </div>
  );
}

// ---------------------------------------------------------------- the group page

interface AdminGroup {
  enabled: boolean;
  levels: boolean;
  people: number;
  goal: { id: string; name: string; target: number; total: number; startDay: string; endDay: string | null; reachedDay: string | null; state: 'open' | 'reached' | 'ended' } | null;
  suggestions: { name: string; chapters: number }[];
}
/** 20270103 as 2027-01-03 for a date field, and back. */
const toField = (d: string | null | undefined) => (d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : '');
const fromField = (s: string) => s.replace(/-/g, '');

function GroupAdmin() {
  const { refresh } = useSession();
  const [g, setG] = useState<AdminGroup | null>(null);
  const [form, setForm] = useState({ name: '', target: 0, start: '', end: '' });
  const [editing, setEditing] = useState<'new' | 'change' | null>(null);
  const [error, setError] = useState<unknown>();
  const today = String(dayOf(Date.now()));
  const load = () => void get<AdminGroup>(`/admin/group?day=${today}`).then(setG, setError);
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g) return error ? <ErrorBox error={error} /> : <Lines />;

  async function setOn(enabled: boolean) {
    try {
      await patch('/admin/settings', { together: { enabled } });
      await refresh();
      load();
      toast(enabled ? 'The group page is on.' : 'The group page is off.');
    } catch (e) {
      setError(e);
    }
  }
  function start(kind: 'new' | 'change', preset?: { name: string; chapters: number }) {
    const cur = g!.goal;
    setForm(kind === 'change' && cur
      ? { name: cur.name, target: cur.target, start: toField(cur.startDay), end: toField(cur.endDay) }
      : { name: preset?.name ?? '', target: preset?.chapters ?? 0, start: toField(today), end: '' });
    setEditing(kind);
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    try {
      await put('/admin/group/goal', { name: form.name, target: Number(form.target), startDay: fromField(form.start), endDay: form.end ? fromField(form.end) : null, replace: editing === 'new' });
      setEditing(null);
      load();
      toast('Saved.');
    } catch (err) {
      setError(err);
    }
  }
  async function end() {
    if (!confirm('End this goal now? The group page keeps the list of who joined.')) return;
    await del('/admin/group/goal');
    load();
  }
  const goal = g.goal;
  return (
    <div className="stack">
      <div className="card stack">
        <label className="check">
          <input type="checkbox" className="switch" checked={g.enabled} disabled={!g.levels} onChange={(e) => void setOn(e.target.checked)} />
          <span><b>Group page</b></span>
        </label>
        <p className="small quiet" style={{ margin: 0 }}>
          {g.levels
            ? 'Off by default. When it is on, each person chooses whether to join. People who joined see each other’s name, level, stage and chapters this week, sorted by name, with no ranking. Everyone else sees the goal and how many have joined.'
            : 'Levels and achievements are off for this server, so the group page is off too. Turn levels on under Server first.'}
        </p>
        <p className="small" style={{ margin: 0 }}>{g.people} {g.people === 1 ? 'person has' : 'people have'} joined.</p>
      </div>

      <div className="card stack">
        <h2>Shared goal</h2>
        {goal ? (
          <>
            <p style={{ margin: 0 }}><b>{goal.name}</b></p>
            <div className="level-bar" aria-hidden><i style={{ width: `${Math.min(1, goal.total / goal.target) * 100}%` }} /></div>
            <p className="small" style={{ margin: 0 }}>
              {goal.total.toLocaleString()} of {goal.target.toLocaleString()} chapters. From {dayLabel(goal.startDay)}{goal.endDay ? ` to ${dayLabel(goal.endDay)}` : ''}.
              {goal.state === 'reached' ? ` Reached on ${dayLabel(goal.reachedDay)}.` : goal.state === 'ended' ? ' Its end day has passed.' : ''}
            </p>
            {!editing && (
              <div className="row wrap">
                <button className="btn small" onClick={() => start('change')}><Pencil /> Change</button>
                <button className="btn small" onClick={() => start('new')}><Plus /> Start a new goal</button>
                <button className="btn small ghost danger" onClick={() => void end()}>End this goal now</button>
              </div>
            )}
          </>
        ) : (
          !editing && (
            <>
              <p className="small quiet" style={{ margin: 0 }}>No goal is set. A goal is a number of chapters, read by everyone together. Some round numbers for {Math.max(1, g.people)} {g.people === 1 ? 'person' : 'people'}:</p>
              <div className="row wrap">
                {g.suggestions.map((s) => <button key={s.name} className="btn small" onClick={() => start('new', s)}>{s.name}: {s.chapters.toLocaleString()}</button>)}
                <button className="btn small ghost" onClick={() => start('new')}>Your own</button>
              </div>
            </>
          )
        )}
        {editing && (
          <form className="stack" onSubmit={(e) => void save(e)}>
            <label className="field"><span>Name</span><input className="input" required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="1,000 chapters by Easter" /></label>
            <label className="field"><span>Chapters</span><input className="input" type="number" min={1} required value={form.target || ''} onChange={(e) => setForm({ ...form, target: Number(e.target.value) })} /></label>
            <div className="row wrap">
              <label className="field grow"><span>Start day</span><input className="input" type="date" required value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></label>
              <label className="field grow"><span>End day (optional)</span><input className="input" type="date" value={form.end} min={form.start} onChange={(e) => setForm({ ...form, end: e.target.value })} /></label>
            </div>
            {editing === 'new' && goal && <p className="tiny quiet" style={{ margin: 0 }}>The current goal closes and every count starts again. Credit already given for a reached goal is kept.</p>}
            {editing === 'change' && goal && form.start !== toField(goal.startDay) && (
              <p className="tiny quiet" style={{ margin: 0 }}>A new start day starts the count again from that day, so the bar goes back to what was read since then.</p>
            )}
            <ErrorBox error={error} />
            <div className="row">
              <button className="btn primary" type="submit">Save</button>
              <button className="btn ghost" type="button" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        )}
        <p className="tiny quiet" style={{ margin: 0 }}>Every chapter a joined person reads or hears in the app counts once a day, from the start day to the end day. Chapters marked by hand do not count. The total never drops when someone leaves, and leaving and joining again adds nothing.</p>
      </div>
    </div>
  );
}

function Storage() {
  const [st, setSt] = useState<{ database: number; uploads: number; backups: number } | null>(null);
  const [schedule, setSchedule] = useState<{ keepDays: number; hour: number }>();
  const [backups, setBackups] = useState<{ name: string; size: number; createdAt: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => {
    void get<typeof st>('/admin/storage').then(setSt);
    void get<{ backups: { name: string; size: number; createdAt: number }[]; keepDays: number; hour: number }>('/admin/backups').then((r) => { setBackups(r.backups); setSchedule(r); });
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
      {schedule && <p className="small quiet">Database snapshots run daily at {String(schedule.hour).padStart(2, '0')}:00 server time. Retention is {schedule.keepDays} days.</p>}
      {backups && <p>{backups[0] ? `Latest successful backup · ${new Date(backups[0].createdAt).toLocaleString()}` : 'No database backup yet.'}</p>}
      <details className="card mb"><summary>What to back up and how to restore</summary>
        <p>These downloads contain the database only. Keep a separate copy of the data volume, including uploads and secret.key, off this server.</p>
        <p>Test the restore on a separate instance. Stop it, restore the volume and matching database, then restart. Verify sign-in, notes and attachments before relying on that backup.</p>
      </details>
      {!backups && <Lines />}
      <ul className="list">
        {backups?.map((b) => (
          <li key={b.name} className="row" style={{ minHeight: 52 }}>
            <span className="grow small"><strong>{b.name}</strong><br /><span className="tiny quiet">{fmtBytes(b.size)}</span></span>
            <a className="btn small ghost" href={`/api/v1/admin/backups/${encodeURIComponent(b.name)}`} download><Download /> Download database</a>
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
