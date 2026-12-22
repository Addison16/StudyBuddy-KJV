import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BookOpen, Check, History, LoaderCircle, MessageCircle, Plus, Send, Square, Trash2, X } from 'lucide-react';
import { Evidence, StudyControls, useStudyOptions } from './StudyControls';
import { readerPath, type StudyReport } from '@sb/shared';
import { useAsk } from '../pages/Ask';
import { manage, usageUrl, usePlan, type Account } from '../lib/plan';
import { useMe } from '../lib/session';
import { ApiError, del, get, streamPost } from '../lib/api';
import { ChatDot } from './ChatDot';
import { Prose, Sheet } from './ui';
import '../styles/chat.css';

type Model = { id: string; name: string };
type Conversation = { id: string; title: string; context: string };
type Message = { meta?: { report?: StudyReport }; role: 'user' | 'assistant'; content: string };
const title = <span className="row"><MessageCircle size={20} aria-hidden />ChatGPT</span>;
const usage = <a href={usageUrl} target="_blank" rel="noreferrer">Manage usage</a>;

export function PlanChat() {
  const me = useMe();
  const plan = usePlan();
  const ask = useAsk();
  const [waiting, setWaiting] = useState(false);
  const dotLabel = plan.active ? 'ChatGPT' : plan.pending ? undefined : plan.personal?.label;
  const open = ask.isOpen && ask.ctx.app === 'plan';
  useEffect(() => () => { ask.close(); }, [me.user.id]);
  if (me.ai.mode === 'off') return null;
  return <>
    {!ask.isOpen && plan.online && plan.visible && dotLabel &&
      <ChatDot key={plan.reset} user={me.user.id} pending={waiting} label={dotLabel} open={ask.openChat} />}
    {plan.active ? <ConversationPanel key={plan.active.id} account={plan.active} open={open} waiting={setWaiting} /> :
      <Sheet open={open} label="ChatGPT" title={title} onClose={ask.close}>
        <div className="plan-intro">
          <span className="plan-icon"><MessageCircle aria-hidden /></span>
          <h3>Ask as you read</h3>
          <p>Connect your ChatGPT plan once to chat here, follow up, and open the verses in each reply.</p>
          {plan.error && <p className="small quiet">{plan.error}</p>}
          <Link className="btn primary" to={manage} onClick={ask.close}>Connect ChatGPT</Link>
          <button className="btn ghost" onClick={() => ask.open({ ...ask.ctx, app: 'other' })}>Other AI options</button>
        </div>
      </Sheet>}
  </>;
}

function ConversationPanel({ account, open, waiting }: { account: Account; open: boolean; waiting: (v: boolean) => void }) {
  const ask = useAsk();
  const { passage, reload } = usePlan();
  const navigate = useNavigate();
  const study = useStudyOptions();
  const [status, setStatus] = useState('');
  const [models, setModels] = useState<Model[]>([]);
  const [model, setModel] = useState('');
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState('');
  const [ref, setRef] = useState<string>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatId, setChatId] = useState<string>();
  const [list, setList] = useState<Conversation[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const tail = useRef(true);
  const handled = useRef(-1);
  const extra = useRef<{ word?: typeof ask.ctx.word; answerId?: string }>({});
  const endpoint = encodeURIComponent(account.id);
  const read = (verse: number) => { ask.close(); navigate(readerPath(verse)); };

  useEffect(() => {
    if (!open || models.length) return;
    const abort = new AbortController();
    setError('');
    get<{ models: Model[] }>('/ai/chatgpt/models?account=' + endpoint, abort.signal).then(r => {
      if (abort.signal.aborted) return;
      setModels(r.models);
      setModel(r.models[0]?.id ?? '');
    }, e => {
      if (abort.signal.aborted) return;
      setError(e.message);
      if (e instanceof ApiError && e.code === 'chatgpt_reconnect') reload();
    });
    return () => abort.abort();
  }, [open, endpoint, retry, models.length, reload]);

  useEffect(() => {
    if (!open || handled.current === ask.key) return;
    handled.current = ask.key;
    setList(undefined);
    const ctx = ask.ctx;
    study.clear();
    if (ctx.ref || ctx.prompt || ctx.word || ctx.answerId) {
      if (!busy) {
        setRef(ctx.ref);
        extra.current = { word: ctx.word, answerId: ctx.answerId };
        setDraft(ctx.prompt ?? (ctx.word ? `What does “${ctx.word.text}” mean here?` : `Help me understand ${ctx.ref}.`));
      }
    }
    tail.current = true;
  }, [open, ask.key, ask.ctx, busy]);
  useEffect(() => () => { controller.current?.abort(); waiting(false); }, [waiting]);
  useEffect(() => {
    if (open && tail.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, open, list]);

  // On iOS the on-screen keyboard shrinks the visual viewport while fixed
  // elements can remain anchored to the layout viewport below it.
  useEffect(() => {
    const view = window.visualViewport;
    const sheet = panel.current?.closest<HTMLElement>('.sheet');
    if (!open || !view || !sheet) return;
    const fit = () => {
      const inset = Math.max(0, window.innerHeight - view.height - view.offsetTop);
      sheet.style.setProperty('--chat-inset', inset + 'px');
      sheet.style.setProperty('--chat-height', Math.floor(view.height) + 'px');
      sheet.style.setProperty('--chat-top', Math.max(0, view.offsetTop) + 'px');
      sheet.classList.toggle('chat-compact', view.height < 510);
      if (tail.current && log.current) log.current.scrollTop = log.current.scrollHeight;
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
  }, [open]);

  function clear() {
    study.clear();
    setList(undefined);
    setMessages([]);
    setChatId(undefined);
    setRef(undefined);
    extra.current = {};
    setDraft('');
    setError('');
  }
  async function history(item?: Conversation) {
    if (busy || loading) return;
    setLoading(true);
    setError('');
    try {
      if (!item) {
        setList((await get<{chats: Conversation[]}>('/ai/chats?account=' + endpoint)).chats);
        return;
      }
      const r = await get<{ chat: { account: string }; messages: Message[] }>('/ai/chats/' + encodeURIComponent(item.id));
      if (r.chat.account !== account.id) throw new Error('This chat belongs to a different account.');
      const ctx = JSON.parse(item.context || '{}');
      clear();
      setChatId(item.id);
      setMessages(r.messages);
      setRef(ctx.ref);
      tail.current = true;
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }

  async function send() {
    const text = draft.trim();
    if (!text || busy || loading || !model || controller.current) return;
    const ctl = new AbortController();
    controller.current = ctl;
    setBusy(true);
    study.sent();
    setStatus('');
    waiting(true);
    setError('');
    setDraft('');
    tail.current = true;
    let complete = false;
    let answer = '';
    setMessages(m => [...m, { role: 'user', content: text }, { role: 'assistant', content: '' }]);
    try {
      await streamPost('/ai/chat', { chatId, study: study.payload, mode: extra.current.word ? 'word' : extra.current.answerId ? 'practice' : 'chat', chatgptAccount: account.id, model, message: text, context: { ref, ...extra.current } },
        (event, data) => {
          if (ctl.signal.aborted) return;
          if (event === 'start') setChatId(data.chatId);
          if (event === 'status') setStatus(data.message);
          if (event === 'study') setMessages(m => [...m.slice(0, -1), { ...m[m.length - 1], meta: { report: data.report } }]);
          if (event === 'text') {
            answer += data.d;
            const content = answer;
            setMessages(m => [...m.slice(0, -1), { role: 'assistant', content }]);
          }
          if (event === 'error') {
            setError(data.message);
            if (data.code === 'chatgpt_reconnect') reload();
            complete = true;
            if (!answer) {
              setDraft(text);
              setMessages(m => m.slice(0, -1));
            }
          }
          if (event === 'done') complete = true;
        }, ctl.signal);
      if (!complete && !ctl.signal.aborted) setError('The reply stopped early. Check your connection and try again.');
    } catch (e) {
      if (!ctl.signal.aborted) {
        if (e instanceof ApiError && e.code === 'chatgpt_reconnect') reload();
        setError(e instanceof ApiError ? e.message : 'Check your internet connection and try again.');
        if (!answer) { setDraft(text); setMessages(m => m.slice(0, -2)); }
      }
    } finally {
      if (ctl.signal.aborted) setError('Reply stopped.');
      controller.current = null;
      setBusy(false);
      waiting(false);
    }
  }

  return <Sheet open={open} label="ChatGPT" title={title} onClose={ask.close}>
    <div className="plan-chat" ref={panel}>
      <div className="row">
        <select className="select grow" aria-label="ChatGPT model" value={model} onChange={e => setModel(e.target.value)}
          disabled={busy || !models.length}>
          {!models.length && <option value="">{error ? 'Models unavailable' : 'Loading models…'}</option>}
          {models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button className="icon-btn" disabled={busy || loading} aria-label="Chat history" aria-pressed={!!list}
          onClick={() => list ? setList(undefined) : void history()}><History /></button>
        <button className="icon-btn" disabled={busy || loading} aria-label="New chat" onClick={clear}><Plus /></button>
      </div>
      <div className="plan-meta"><span>Using ChatGPT plan</span>{usage}</div>
      {!list && <StudyControls options={study} busy={busy || loading} question={draft} passage={ref} provider="ChatGPT" />}
      <div className="plan-log" ref={log} onScroll={e => {
        const el = e.currentTarget;
        tail.current = el.scrollHeight - el.scrollTop - el.clientHeight < 70;
      }}>
        {list ? <>
          <h3>Study Buddy chats</h3>
          {!list.length && <p className="quiet small">You have no saved chats here yet.</p>}
          {list.map(item => <div className="row plan-summary" key={item.id}>
            <button className="btn ghost grow" disabled={loading} onClick={() => void history(item)}>{item.title}</button>
            <button className="icon-btn" disabled={loading} aria-label={'Delete ' + item.title} onClick={async () => {
              if (!confirm('Delete this Study Buddy conversation?')) return;
              try {
                await del('/ai/chats/' + encodeURIComponent(item.id));
                if (chatId === item.id) clear();
                setList(list.filter(c => c.id !== item.id));
              } catch (e) { setError((e as Error).message); }
            }}><Trash2 size={16} /></button>
          </div>)}
        </> : <div className="chat">
          {!messages.length && <div className="plan-intro">
            <span className="plan-icon"><BookOpen aria-hidden /></span>
            <h3>What are you studying?</h3>
            <p className="small quiet">Questions and attached passages go to OpenAI. Study Buddy saves the conversation for you.</p>
            {!draft && <button className="btn small" onClick={() => setDraft(ref ? 'What does this passage mean in context?' : 'What does the KJV say about faith?')}>{ref ? 'Explain this passage' : 'Start with faith'}</button>}
          </div>}
          {messages.map((m, i) => m.role === 'user' ? <div key={i} className="msg me">{m.content}</div> :
            <div key={i} className="msg ai">{m.content && <Prose text={m.content} onRef={p => read(p.start)} />}<Evidence report={m.meta?.report} read={read} /></div>)}
          {busy && <span role="status" className="row tiny quiet"><LoaderCircle className="ring-spin" size={15} aria-hidden /> {status || 'Answering…'}</span>}
        </div>}
      </div>
      {error && <div role="alert" className="error-box small">{error}
        {!model && <button className="btn small" onClick={() => setRetry(n => n + 1)}>Try again</button>}
        <Link to={manage} onClick={ask.close}>AI help</Link></div>}
      {!list && <>
        {(ref || passage) && <div className="row wrap">
          {ref && <button className="chip" aria-label={'Remove ' + ref} disabled={busy} onClick={() => { setRef(undefined); extra.current = {}; }}>
            <Check size={14} aria-hidden /> {ref} <X size={14} aria-hidden /></button>}
          {passage && ref !== passage && <button className="chip" disabled={busy} onClick={() => { setRef(passage); extra.current = {}; }}>+ Add {passage}</button>}
        </div>}
        <form className="plan-composer" onSubmit={e => { e.preventDefault(); void send(); }}>
          <textarea className="textarea grow" rows={2} value={draft} maxLength={8000} aria-label="Message ChatGPT" placeholder="Ask ChatGPT…"
            onChange={e => setDraft(e.target.value)} onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) {
                e.preventDefault(); void send();
              }
            }} />
          {busy ? <button className="btn" aria-label="Stop reply" type="button" onClick={() => controller.current?.abort()}><Square size={16}/></button> :
            <button className="btn primary" aria-label="Send to ChatGPT" disabled={!draft.trim() || !model || loading}><Send size={18}/></button>}
        </form>
      </>}
      <div className="plan-meta">
        <Link to={manage} onClick={ask.close}>{account.label}</Link>
        <button className="btn ghost small" disabled={busy} onClick={() => ask.open({ app: 'other', ref, prompt: draft })}>Other AI options</button>
      </div>
    </div>
  </Sheet>;
}
