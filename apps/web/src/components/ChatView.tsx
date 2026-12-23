// The parts both chats share: replies with links, saved chats, and what the assistant may see.
import { useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Eye, EyeOff, LoaderCircle, RotateCcw, Trash2 } from 'lucide-react';
import { BOOKS, chatBlocks, formatPassage, readerPath, vChapter, vVerse, type ChatPiece, type Passage } from '@sb/shared';
import type { ChatSummary, Conversation } from '../lib/conversation';
import { setPrefs, usePrefs } from '../lib/prefs';
import { useAsk } from '../pages/Ask';
import { Evidence } from './StudyControls';
import { toast } from './ui';

/** Open a passage or page from a chat, with a way straight back to the same place in it. */
export function useChatLinks() {
  const ask = useAsk();
  const navigate = useNavigate();
  const go = (to: string, name: string) => {
    ask.close();
    navigate(to, { state: { lookup: true } });
    toast(`Opened ${name}.`, { label: 'Back to chat', run: ask.reopen }, 12_000);
  };
  return { page: go, passage: (p: Passage) => go(passagePath(p), formatPassage(p)) };
}
function passagePath(p: Passage) {
  const range = p.end > p.start && vChapter(p.start) === vChapter(p.end);
  return readerPath(p.start) + (range ? `${vVerse(p.start) === 1 ? '/1' : ''}?end=${vVerse(p.end)}` : '');
}
type Links = ReturnType<typeof useChatLinks>;

function Pieces({ pieces, links }: { pieces: ChatPiece[]; links: Links }) {
  return <>{pieces.map((p, i) => {
    switch (p.type) {
      case 'text': return <span key={i}>{p.text}</span>;
      case 'ref': return <Link key={i} className="reflink" title={`Open ${formatPassage(p.passage)}`} to={passagePath(p.passage)} onClick={e => { e.preventDefault(); links.passage(p.passage); }}>{p.text}</Link>;
      case 'link': return <Link key={i} to={p.to} onClick={e => { e.preventDefault(); links.page(p.to, p.text); }}>{p.text}</Link>;
      case 'bold': return <strong key={i}><Pieces pieces={p.pieces} links={links} /></strong>;
      case 'italic': return <em key={i}><Pieces pieces={p.pieces} links={links} /></em>;
    }
  })}</>;
}

export function ChatText({ text, about }: { text: string; about?: string }) {
  const links = useChatLinks();
  const blocks = useMemo(() => chatBlocks(text, about), [text, about]);
  return <div className="prose chat-text">{blocks.map((b, i) => {
    if (b.type === 'list') {
      const items = b.items.map((x, j) => <li key={j}><Pieces pieces={x} links={links} /></li>);
      return b.ordered ? <ol key={i} start={b.start}>{items}</ol> : <ul key={i}>{items}</ul>;
    }
    const body = <Pieces pieces={b.pieces} links={links} />;
    return b.type === 'heading' ? <p key={i}><strong>{body}</strong></p> : b.type === 'quote' ? <blockquote key={i}>{body}</blockquote> : <p key={i}>{body}</p>;
  })}</div>;
}

export function ChatMessages({ chat, about, retry }: { chat: Conversation; about?: string; retry: (text: string) => void }) {
  const links = useChatLinks();
  const last = chat.messages.length - 1;
  return <>
    {chat.messages.map((m, i) => m.role === 'assistant'
      ? <div key={i} className="msg ai">
        {m.content && <ChatText text={m.content} about={about} />}
        <Evidence report={m.meta?.report} read={id => links.passage({ start: id, end: id })} />
      </div>
      : <div key={i} className="msg-pair">
        <div className="msg me">{m.content}</div>
        {i === last && !chat.busy && <div role="alert" className="error-box small">
          <span>{m.meta?.error ?? 'This question has no reply yet.'}</span>
          <button className="btn small" type="button" onClick={() => retry(m.content)}><RotateCcw size={14} aria-hidden /> Ask again</button>
        </div>}
      </div>)}
    {chat.busy && chat.messages[last]?.role !== 'assistant' && <span role="status" className="row tiny quiet">
      <LoaderCircle className="ring-spin" size={15} aria-hidden /> {chat.status || 'Answering… You can close this. The reply will be saved.'}
    </span>}
  </>;
}

const when = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(new Date(at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });

export function ChatHistory({ chat, list, open }: { chat: Conversation; list: ChatSummary[]; open: (item: ChatSummary) => void }) {
  return <div className="chat-history">
    <h3>Your saved chats</h3>
    {!list.length && <p className="quiet small">You have no saved chats here yet.</p>}
    {list.map(item => <div className="row plan-summary" key={item.id}>
      <button className="btn ghost grow" disabled={chat.loading} aria-current={item.id === chat.chatId || undefined} onClick={() => open(item)}>
        <span className="grow">{item.title}</span><span className="tiny quiet">{when(item.updatedAt)}</span>
      </button>
      <button className="icon-btn" disabled={chat.loading} aria-label={'Delete ' + item.title} onClick={() => {
        if (confirm('Delete this Study Buddy conversation?')) void chat.remove(item);
      }}><Trash2 size={16} /></button>
    </div>)}
  </div>;
}

/** What is on the screen behind the chat, in words. */
function screenName(path: string) {
  const [, area, a, b] = path.split('/');
  if (area === 'read') {
    const book = BOOKS.find(x => x.slug === a);
    return book ? `${book.name} ${b ?? 1}` : 'your open chapter';
  }
  if (area === 'studies' && a && a !== 'new' && a !== 'apocrypha') return 'this study';
  if (area === 'answers' && a) return 'this answer';
}

/** What to send with a question about the person's place in the app and their own notes. */
export function useChatSight() {
  const { pathname } = useLocation();
  const { aiNotes, aiPage } = usePrefs();
  const screen = screenName(pathname);
  return { screen, sharing: !!screen && aiPage, context: { page: screen && aiPage ? pathname : undefined, includeNotes: aiNotes === true } };
}

export function ChatSight({ service, busy }: { service: string; busy: boolean }) {
  const { aiNotes } = usePrefs();
  const { screen, sharing } = useChatSight();
  return <>
    {aiNotes === null && <div className="card chat-consent small" role="group" aria-label="Use my notes">
      <p><strong>Let the chat use your notes?</strong> When you ask, the notes, highlights, bookmarks and study answers that fit your question are sent to {service}. Prayers are never sent. You can change this in the study options.</p>
      <div className="row wrap">
        <button className="btn primary small" type="button" onClick={() => setPrefs({ aiNotes: true })}>Use my notes</button>
        <button className="btn small" type="button" onClick={() => setPrefs({ aiNotes: false })}>Not now</button>
      </div>
    </div>}
    {screen && <button type="button" className="chip" disabled={busy} aria-pressed={sharing} onClick={() => setPrefs({ aiPage: !sharing })}
      title={sharing ? 'The chat can see this page. Tap to stop.' : 'The chat cannot see this page. Tap to share it.'}>
      {sharing ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />} {sharing ? `Sees ${screen}` : `Not sharing ${screen}`}
    </button>}
  </>;
}
