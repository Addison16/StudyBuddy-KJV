import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { BookOpen, Check, History, MessageCircle, Plus, Send, Square, X } from 'lucide-react';
import { StudyControls, useStudyOptions } from './StudyControls';
import { ChatHistory, ChatMessages, ChatSight, useChatSight } from './ChatView';
import { useConversation, type ChatSummary } from '../lib/conversation';
import { useAsk } from '../pages/Ask';
import { manage, usageUrl, usePlan, type Account } from '../lib/plan';
import { useMe } from '../lib/session';
import { ApiError, get } from '../lib/api';
import { ChatDot } from './ChatDot';
import { Sheet } from './ui';
import '../styles/chat.css';

type Model = { id: string; name: string };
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
  const me = useMe();
  const study = useStudyOptions();
  const sight = useChatSight();
  const [ref, setRef] = useState<string>();
  const extra = useRef<{ word?: typeof ask.ctx.word; answerId?: string }>({});
  const chat = useConversation(me.user.id, { account: account.id }, ({ ref, word, answerId }) => {
    setRef(ref);
    extra.current = { word, answerId };
  }, code => { if (code === 'chatgpt_reconnect') reload(); });
  const { messages, busy, loading, list, resume, fresh } = chat;
  const [models, setModels] = useState<Model[]>([]);
  const [model, setModel] = useState('');
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState('');
  const [modelError, setModelError] = useState('');
  const error = modelError || chat.error;
  const panel = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const tail = useRef(true);
  const handled = useRef(-1);
  const endpoint = encodeURIComponent(account.id);

  useEffect(() => {
    if (!open || models.length) return;
    const abort = new AbortController();
    setModelError('');
    get<{ models: Model[] }>('/ai/chatgpt/models?account=' + endpoint, abort.signal).then(r => {
      if (abort.signal.aborted) return;
      setModels(r.models);
      setModel(r.models[0]?.id ?? '');
    }, e => {
      if (abort.signal.aborted) return;
      setModelError(e.message);
      if (e instanceof ApiError && e.code === 'chatgpt_reconnect') reload();
    });
    return () => abort.abort();
  }, [open, endpoint, retry, models.length, reload]);

  useEffect(() => {
    if (!open || handled.current === ask.key) return;
    const first = handled.current === -1;
    handled.current = ask.key;
    if (list) void chat.history();
    const ctx = ask.ctx;
    // Asking about a verse, word or answer after a restart begins a chat. Opening the chat itself brings back the last one.
    if (first) {
      if (ctx.ref || ctx.word || ctx.answerId) fresh();
      else void resume();
    }
    study.clear();
    if (ctx.ref || ctx.prompt || ctx.word || ctx.answerId) {
      if (!busy) {
        setRef(ctx.ref);
        extra.current = { word: ctx.word, answerId: ctx.answerId };
        setDraft(ctx.prompt ?? (ctx.word ? `What does “${ctx.word.text}” mean here?` : `Help me understand ${ctx.ref}.`));
      }
    }
    tail.current = true;
  }, [open, ask.key, ask.ctx, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    waiting(busy);
    return () => waiting(false);
  }, [busy, waiting]);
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

  function leave(next?: string) {
    study.clear();
    setRef(next);
    extra.current = {};
    tail.current = true;
  }
  function openSaved(item: ChatSummary) {
    study.clear();
    tail.current = true;
    setDraft('');
    void chat.open(item.id);
  }
  function send(question: string) {
    const text = question.trim();
    if (!text || busy || loading || !model) return;
    tail.current = true;
    if (text === draft.trim()) setDraft('');
    void chat.send(text, {
      study: study.payload, mode: extra.current.word ? 'word' : extra.current.answerId ? 'practice' : 'chat',
      chatgptAccount: account.id, model, context: { ref, ...extra.current, ...sight.context },
    });
    study.sent();
  }

  return <Sheet open={open} label="ChatGPT" title={title} onClose={ask.close}>
    <div className="plan-chat" ref={panel}>
      <div className="row">
        <select className="select grow" aria-label="ChatGPT model" value={model} onChange={e => setModel(e.target.value)}
          disabled={busy || !models.length}>
          {!models.length && <option value="">{error ? 'Models unavailable' : 'Loading models…'}</option>}
          {models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button className="icon-btn" disabled={loading} aria-label="Chat history" aria-pressed={!!list}
          onClick={() => void chat.history()}><History /></button>
        <button className="icon-btn" disabled={busy || loading} aria-label="New chat" onClick={() => { fresh(); leave(); setDraft(''); }}><Plus /></button>
      </div>
      <div className="plan-meta"><span>Using ChatGPT plan</span>{usage}</div>
      {!list && <StudyControls options={study} busy={busy || loading} question={draft} passage={ref} provider="ChatGPT" />}
      <div className="plan-log" ref={log} onScroll={e => {
        const el = e.currentTarget;
        tail.current = el.scrollHeight - el.scrollTop - el.clientHeight < 70;
      }}>
        {list ? <ChatHistory chat={chat} list={list} open={openSaved} /> : <div className="chat">
          {!messages.length && loading && <p className="quiet small" role="status">Opening your last chat…</p>}
          {!messages.length && !loading && !busy && <div className="plan-intro">
            <span className="plan-icon"><BookOpen aria-hidden /></span>
            <h3>What are you studying?</h3>
            <p className="small quiet">Questions and attached passages go to OpenAI. Study Buddy saves the conversation for you.</p>
            {!draft && <button className="btn small" onClick={() => setDraft(ref ? 'What does this passage mean in context?' : 'What does the KJV say about faith?')}>{ref ? 'Explain this passage' : 'Start with faith'}</button>}
          </div>}
          <ChatMessages chat={chat} about={ref} retry={send} />
        </div>}
      </div>
      {error && <div role="alert" className="error-box small">{error}
        {!model && <button className="btn small" onClick={() => setRetry(n => n + 1)}>Try again</button>}
        <Link to={manage} onClick={ask.close}>AI help</Link></div>}
      {!list && <>
        <div className="row wrap">
          <ChatSight service="ChatGPT" busy={busy} />
          {ref && <button className="chip" aria-label={'Remove ' + ref} disabled={busy} onClick={() => { setRef(undefined); extra.current = {}; }}>
            <Check size={14} aria-hidden /> {ref} <X size={14} aria-hidden /></button>}
          {passage && ref !== passage && <button className="chip" disabled={busy} onClick={() => { setRef(passage); extra.current = {}; }}>+ Add {passage}</button>}
        </div>
        <form className="plan-composer" onSubmit={e => { e.preventDefault(); send(draft); }}>
          <textarea className="textarea grow" rows={2} value={draft} maxLength={8000} aria-label="Message ChatGPT" placeholder="Ask ChatGPT…"
            onChange={e => setDraft(e.target.value)} onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) {
                e.preventDefault(); send(draft);
              }
            }} />
          {busy ? <button className="btn" aria-label="Stop reply" type="button" onClick={chat.stop}><Square size={16}/></button> :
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
