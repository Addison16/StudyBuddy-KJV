import { useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { type ChatApp, replyRefs, studyPrompt } from '../lib/chat-apps';
import { auditQuotes } from '@sb/shared';
import { bibleNow, passageVerses, verseTextOf } from '../lib/library';

export function ChatAppQuestion({ app, question, change, passage, read }: {
  app: ChatApp; question: string; change: (v: string) => void; passage?: string; read: (verse: number) => void;
}) {
  const [reply, setReply] = useState('');
  const [copied, setCopied] = useState('');
  const [manual, setManual] = useState(false);
  const preview = useRef<HTMLTextAreaElement>(null);
  const bible = bibleNow();
  const prompt = useMemo(() => studyPrompt(question, passage,
    bible ? (range, max) => passageVerses(bible, range, max) : undefined), [question, passage, bible]);
  const audit = useMemo(() => bible && reply.trim() ? auditQuotes(reply, id => verseTextOf(bible, id)) : null, [bible, reply]);
  const refs = useMemo(() => replyRefs(reply), [reply]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(prompt);
      setManual(false);
    } catch {
      setManual(true);
      const el = preview.current;
      if (el) {
        el.closest('details')?.setAttribute('open', '');
        el.focus();
        el.select();
        el.setSelectionRange(0, el.value.length);
      }
    }
  }

  return (
    <div className="stack mt ai-handoff">
      <p className="small quiet">Use your {app.label} account in its own chat. Copy the question, open {app.label}, then paste and send it there. No API key needed.</p>
      <label className="field">
        <span>Your question{passage && ` · ${passage}`}</span>
        <textarea className="textarea" placeholder="What would you like to study?" rows={3} maxLength={8000} value={question} onChange={(e) => change(e.target.value)} />
      </label>
      <details>
        <summary className="small">Preview what you’ll copy</summary>
        <textarea className="textarea mt" aria-label="Study prompt" ref={preview} readOnly rows={7} value={prompt} onFocus={(e) => e.target.select()} />
      </details>
      <div className="row wrap">
        <button type="button" className="btn primary grow" disabled={!prompt} onClick={() => void copy()}>
          {prompt && copied === prompt ? <><Check aria-hidden /> Copied</> : <><Copy aria-hidden /> Copy prompt</>}
        </button>
        <a className="btn grow" href={app.url} target="_blank" rel="noopener noreferrer">Open {app.label} <ExternalLink aria-hidden /></a>
      </div>
      <p className="tiny quiet" role="status">{manual ? 'Press and hold the selected text and tap Copy. Then open the chat.' : 'Opening the chat sends no question or notes. Check the preview before you paste.'}</p>
      <details>
        <summary>Check a reply against the KJV</summary>
        <label className="field mt">
          <span>Paste the reply here to find its Bible references</span>
          <textarea className="textarea" rows={4} maxLength={30000} value={reply} onChange={(e) => setReply(e.target.value)} />
        </label>
        <p className="tiny quiet mt">This check runs on your device. Open each reference to compare the wording yourself.</p>
        {audit && <div role="status" className="small">
          <p>{audit.matched} {audit.matched === 1 ? 'quoted phrase matches' : 'quoted phrases match'} adjacent KJV references. Check the interpretation yourself.</p>
          {audit.warnings.map(w => <p key={w}>{w}</p>)}
        </div>}
        {reply.trim() && !refs.length && <p className="small">No references found. Look for a reference such as John 3:16.</p>}
        <div className="chips mt" aria-label="References to review">
          {refs.map(({ text, passage: p }) => p
            ? <button key={text} className="chip" onClick={() => read(p.start)}>{text}</button>
            : <span key={text} className="chip">{text} (not found)</span>)}
        </div>
      </details>
    </div>
  );
}
