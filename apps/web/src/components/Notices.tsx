// Notes from the server or an admin to this person, such as why their study was taken down.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Bell, Check, EyeOff } from 'lucide-react';
import type { Takedown } from '@sb/shared';
import { fmtDate, get, isOffline, post } from '../lib/api';

interface Notice { id: string; kind: string; title: string; body: string; link: string | null; createdAt: number; readAt: number | null }

/** Unread notes, shown on Home until the person marks each one read. */
export function Notices() {
  const [list, setList] = useState<Notice[]>([]);
  useEffect(() => {
    get<{ notices: Notice[] }>('/me/notices').then(
      (r) => setList(r.notices.filter((n) => !n.readAt)),
      (e) => { if (!isOffline(e)) console.warn(e); },
    );
  }, []);
  if (!list.length) return null;
  async function read(id: string) {
    setList((l) => l.filter((n) => n.id !== id));
    await post(`/me/notices/${id}/read`).catch(() => undefined);
  }
  return (
    <div className="stack mb" aria-live="polite">
      {list.map((n) => (
        <div key={n.id} className="card stack notice" role="status">
          <p className="eyebrow row" style={{ gap: 6 }}><Bell size={14} aria-hidden /> A note for you · {fmtDate(n.createdAt)}</p>
          <h2 style={{ margin: 0 }}>{n.title}</h2>
          <p className="small" style={{ margin: 0, whiteSpace: 'pre-line' }}>{n.body}</p>
          <div className="row wrap">
            {n.link && <Link className="btn small primary" to={n.link} onClick={() => void read(n.id)}>Open it</Link>}
            <button className="btn small ghost" onClick={() => void read(n.id)}><Check /> Got it</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** On a study or answer an admin took down, shown to its author and admins. */
export function TakedownBanner({ takedown, live, mine }: { takedown?: Takedown | null; live: boolean; mine: boolean }) {
  if (!takedown || live) return null;
  return (
    <div className="error-box stack mb" role="status">
      <strong className="row" style={{ gap: 6 }}><EyeOff size={16} aria-hidden /> Taken down by {takedown.by} on {fmtDate(takedown.at)}</strong>
      <span>{takedown.reason}</span>
      <span className="small quiet">{mine ? 'Only you can see it now. Change it, then share it again.' : 'Only its author and admins can see it now.'}</span>
    </div>
  );
}
