// The parts both chats share: replies with links, saved chats, and what the assistant may see.
import { useEffect, useMemo, useRef, type RefObject, type UIEvent } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router';
import { Eye, EyeOff, History, LoaderCircle, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { BOOKS, chatBlocks, formatPassage, readerPath, vChapter, vVerse, type ChatPiece, type Passage } from '@sb/shared';
import type { ChatSummary, Conversation } from '../lib/conversation';
import { setPrefs, usePrefs } from '../lib/prefs';
import { useAsk } from '../pages/Ask';
import { Evidence } from './StudyControls';
import { toast } from './ui';

/** Keep the actions in the sheet header, outside both the transcript and saved chats. */
export function ChatActions({ chat, reset, input }: {
  chat: Conversation; reset: () => void; input: RefObject<HTMLTextAreaElement | null>;
}) {
  function start() {
    // History unmounts the input. Mount it before focusing during the same tap on iOS.
    flushSync(() => { chat.fresh(); reset(); });
    input.current?.focus();
  }

  return <div className="chat-actions row">
    <button className="icon-btn" type="button" disabled={chat.loading} aria-label="Chat history" title="Chat history"
      aria-pressed={!!chat.list} onClick={() => void chat.history()}><History aria-hidden /></button>
    <button type="button" className="btn new-chat" disabled={chat.busy || chat.loading} onClick={start}>
      <Plus aria-hidden /> New chat
    </button>
  </div>;
}

/** Scroll only the messages. Leave the reader in place when they scroll back to an earlier answer. */
export function useChatLog(open: boolean, { messages, list, busy }: Conversation) {
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const tail = useRef(true);
  useEffect(() => {
    if (!open || !log.current) return;
    if (list || !messages.length) log.current.scrollTop = 0;
    else if (tail.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, open, list, busy]);

  const hasMessages = !list && messages.length > 0;
  // On iOS the on-screen keyboard shrinks the visual viewport while fixed
  // elements can remain anchored to the layout viewport below it.
  useEffect(() => {
    const view = window.visualViewport;
    const sheet = log.current?.closest<HTMLElement>('.sheet');
    if (!open || !view || !sheet) return;
    const fit = () => {
      const inset = Math.max(0, window.innerHeight - view.height - view.offsetTop);
      sheet.style.setProperty('--chat-inset', inset + 'px');
      sheet.style.setProperty('--chat-height', Math.floor(view.height) + 'px');
      sheet.style.setProperty('--chat-top', Math.max(0, view.offsetTop) + 'px');
      sheet.classList.toggle('chat-compact', view.height < 510);
      if (hasMessages && tail.current && log.current) log.current.scrollTop = log.current.scrollHeight;
    };
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
      sheet.classList.remove('chat-compact');
      for (const name of ['--chat-inset','--chat-height','--chat-top']) sheet.style.removeProperty(name);
    };
  }, [open, hasMessages]);

  function onScroll(e: UIEvent<HTMLDivElement>) {
    if (!hasMessages) return;
    const el = e.currentTarget;
    tail.current = el.scrollHeight - el.scrollTop - el.clientHeight < 70;
  }
  return { input, tail, logProps: { className: 'chat-log', ref: log, onScroll } };
}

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

// Keep the one-time prompt in the scrollable area so it cannot crowd out the question box.
export function ChatConsent({ service }: { service: string }) {
  const { aiNotes } = usePrefs();
  if (aiNotes !== null) return null;
  return <div className="card chat-consent small" role="group" aria-label="Use my notes">
    <p><strong>Let the chat use your notes?</strong> When you ask, the notes, highlights, bookmarks and study answers that fit your question are sent to {service}. Prayers are never sent. You can change this in the study options.</p>
    <div className="row wrap">
      <button className="btn primary small" type="button" onClick={() => setPrefs({ aiNotes: true })}>Use my notes</button>
      <button className="btn small" type="button" onClick={() => setPrefs({ aiNotes: false })}>Not now</button>
    </div>
  </div>;
}

export function ChatSight({ busy }: { busy: boolean }) {
  const { screen, sharing } = useChatSight();
  if (!screen) return null;
  return <button type="button" className="chip" disabled={busy} aria-pressed={sharing} onClick={() => setPrefs({ aiPage: !sharing })}
    title={sharing ? 'The chat can see this page. Tap to stop.' : 'The chat cannot see this page. Tap to share it.'}>
    {sharing ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />} {sharing ? `Sees ${screen}` : `Not sharing ${screen}`}
  </button>;
}
