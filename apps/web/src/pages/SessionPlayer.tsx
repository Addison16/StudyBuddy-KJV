import { CompareStudy, Handout, SessionAnswers } from '../components/StudyDocuments';
import { useMotionSettings } from '../lib/motion';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Brain, Check, CircleHelp, Flag, HandHeart, Lightbulb, MessageSquareText, Footprints, ListChecks } from 'lucide-react';
import { BLOCK_INFO, newId, parseRef, readerPath, vVerse, type Block, type Passage, type Session } from '@sb/shared';
import { passageVerses, useBible } from '../lib/library';
import { userDb } from '../lib/db';
import { getRecord, patchRecord, putRecord, useRecord } from '../lib/sync';
import { BackLink, ErrorBox, Lines, Prose, toast, useTitle } from '../components/ui';
import { sessionKey, useStudy, type SessionPlace, type StudyProgress } from './Studies';
import { useMe } from '../lib/session';
import { chapterAct, logActs, logFirst, wholeChapters, type Act } from '../lib/game';
import { activityId } from '@sb/shared';

const ICONS: Record<Block['type'], typeof BookOpen> = {
  read: BookOpen, teach: Lightbulb, reflect: MessageSquareText, check: ListChecks, memorize: Brain, pray: HandHeart, act: Footprints, followup: Flag,
};

export function SessionPlayer() {
  const { id, n } = useParams();
  // Dexie keeps the last query result while the next record loads. Start a
  // fresh subscription before the player writes its first position.
  return <StudySession key={id + '/' + n} id={id!} n={Number(n)} />;
}

function StudySession({ id, n }: { id: string; n: number }) {
  const { study, summary, error } = useStudy(id);
  const me = useMe();
  const idx = Math.max(0, n - 1);
  const place = useRecord<SessionPlace | { completed: true; version: number }>('reading', sessionKey(id, idx));
  useTitle(study ? `${study.title}, session ${idx + 1}` : 'Session');
  if (error) return <div className="page"><ErrorBox error={error} /></div>;
  if (!study || place === undefined) return <div className="page"><Lines /></div>;
  const session = study.sessions[idx];
  if (!session) return <div className="page"><p>That session does not exist.</p><Link to={`/studies/${id}`}>Back to the study</Link></div>;
  // A session in a study you wrote yourself earns no points. It still counts toward the seals for sessions.
  const own = summary ? summary.ownerId === me.user.id : false;
  const version = summary?.version ?? 1;
  const initial = place && !('completed' in place) && place.version === version && place.title === session.title && place.steps === session.blocks.length && place.step >= 0 && place.step < place.steps ? place.step : 0;
  return <Player version={version} initial={initial} key={`${id}-${idx}-${version}`} studyId={id} title={study.title} session={session} index={idx} total={study.sessions.length} depth={study.depth} minutes={session.minutes ?? study.minutes ?? 0} own={own} />;
}

export function Player({ initial = 0, version = 1, studyId, title, session, index, total, preview, depth = 1, minutes = 0, own = false }: {
  initial?: number; version?: number; studyId: string; title: string; session: Session; index: number; total: number; preview?: boolean; depth?: number; minutes?: number; own?: boolean;
}) {
  const started = useRef(Date.now());
  const navigate = useNavigate();
  const { reduce, duration } = useMotionSettings('motion');
  const [step, setStep] = useState(initial);
  const [finished, setFinished] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const steps = session.blocks;
  const topRef = useRef<HTMLDivElement>(null);
  const action = steps[step]?.type;
  useEffect(() => {
    if (preview || finished || !action) return;
    const place: SessionPlace = {
      studyId, version, session: index, title: session.title, step, steps: steps.length,
      action: action === 'reflect' ? 'Reflection' : BLOCK_INFO[action].label,
    };
    void putRecord('reading', sessionKey(studyId, index), place);
  }, [studyId, index, version, step, preview, finished, action, steps.length, session.title]);
  useEffect(() => {
    topRef.current?.scrollIntoView({ block: 'start' });
  }, [step]);

  async function finish() {
    if (finishing) return;
    if (preview) return setFinished(true);
    setFinishing(true);
    try {
      const db = userDb();
      // Commit progress and the cleared position together before showing the completion screen.
      await db.transaction('rw', db.records, db.outbox, async () => {
        const p = (await getRecord<StudyProgress>('progress', studyId)) ?? { done: [] };
        const done = [...new Set([...p.done, index])].sort((a, b) => a - b);
        await putRecord('progress', studyId, { done, last: index, at: Date.now() }, db);
        // A stale deletion loses to an in-flight step update. A completion marker follows edit order.
        await putRecord('reading', sessionKey(studyId, index), { completed: true, version }, db);
      });
    } catch {
      setFinishing(false);
      toast('Could not save your progress. Please try Finish session again.');
      return;
    }
    setFinished(true);
    // The session counts when it took at least a quarter of its stated minutes. Whole chapters read in it count as reading.
    // A session finished faster writes nothing, because a record is written once: a later, slower run can then still count.
    const spent = Math.round((Date.now() - started.current) / 1000);
    if (minutes && spent < (minutes * 60) / 4) return;
    const at = Date.now();
    const acts: Act[] = [{ id: activityId.session(studyId, index), data: { study: studyId, n: index, of: total, depth, minutes, spent, own, at } }];
    for (const b of session.blocks) if (b.type === 'read') for (const [book, ch] of wholeChapters(b.ref)) acts.push(chapterAct(book, ch, 'session'));
    void logActs(acts);
  }

  if (finished)
    return (
      <div className="page center" style={{ paddingTop: 48 }}>
        <DoneRing />
        <h1 className="mt">Session {index + 1} done</h1>
        <p className="quiet">{session.title}</p>
        <div className="row mt" style={{ justifyContent: 'center' }}>
          {preview ? (
            <button className="btn" onClick={() => { setFinished(false); setStep(0); }}>Preview again</button>
          ) : (
            <>
              <Link className="btn" to={`/studies/${studyId}`}>Back to the study</Link>
              {index + 1 < total && <Link className="btn primary" to={`/studies/${studyId}/session/${index + 2}`}>Next session</Link>}
            </>
          )}
        </div>
      </div>
    );

  const b = steps[step];
  return (
    <div className="page" ref={topRef}>
      {!preview && <BackLink to={`/studies/${studyId}`}>{title}</BackLink>}
      <p className="eyebrow mt">Session {index + 1} of {total}{session.minutes ? ` · about ${session.minutes} minutes` : ''}</p>
      <h1>{session.title}</h1>
      <p className="small quiet" aria-live="polite">Step {step + 1} of {steps.length}</p>
      <div className="dots mt mb" role="img" aria-label={`Step ${step + 1} of ${steps.length}`}>
        {steps.map((_, i) => <i key={i} className={i < step ? 'on' : i === step ? 'cur' : ''} />)}
      </div>
      {!b ? (
        <p className="quiet">This session has no steps yet.</p>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div key={step} className="block" initial={reduce ? { opacity: 0 } : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, x: -16 }} transition={{ duration: duration(0.2) }}>
            <BlockView block={b} studyId={studyId} s={index} i={step} preview={preview} />
          </motion.div>
        </AnimatePresence>
      )}
      <div className="player-foot">
        <button className="btn" onClick={() => setStep(step - 1)} disabled={finishing || step === 0}>Back</button>
        {step < steps.length - 1 ? (
          <button className="btn primary" onClick={() => setStep(step + 1)}>Next</button>
        ) : (
          <button className="btn primary" disabled={finishing} onClick={() => void finish()}><Check /> {finishing ? 'Saving…' : 'Finish session'}</button>
        )}
      </div>
      {!preview && <button className="btn ghost small" disabled={finishing} onClick={() => navigate(`/studies/${studyId}`)}>Leave for now. Your answers are saved.</button>}
      {!preview && <SessionAnswers id={studyId} session={index + 1} />}
    </div>
  );
}

function DoneRing() {
  const { reduce, duration } = useMotionSettings('motion');
  const C = 2 * Math.PI * 34;
  return (
    <svg className="done-ring" width="96" height="96" viewBox="0 0 80 80" aria-hidden>
      <circle cx="40" cy="40" r="34" fill="none" stroke="var(--line)" strokeWidth="5" />
      <motion.circle cx="40" cy="40" r="34" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" transform="rotate(-90 40 40)" strokeDasharray={C}
        initial={{ strokeDashoffset: reduce ? 0 : C }} animate={{ strokeDashoffset: 0 }} transition={{ duration: duration(0.3), ease: 'easeOut' }} />
      <motion.path d="M27 41 l9 9 l17 -19" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ delay: duration(0.25), duration: duration(0.2) }} />
    </svg>
  );
}

function Label({ type }: { type: Block['type'] }) {
  const Icon = ICONS[type];
  return <div className="block-label"><Icon aria-hidden /> {BLOCK_INFO[type].label}</div>;
}

export function BlockView({ block: b, studyId, s, i, preview }: { block: Block; studyId: string; s: number; i: number; preview?: boolean }) {
  const { bible } = useBible();
  const rid = `${studyId}:${s}:${i}`;
  const navigate = useNavigate();
  const state = { lookup: true, fromStep: b.type === 'reflect' ? 'reflection' : `step ${i + 1}` };
  const onRef = (p: Passage) => navigate(readerPath(p), { state });
  const saved = useRecord<{ text?: string; choice?: number; done?: boolean }>('responses', preview ? undefined : rid);

  switch (b.type) {
    case 'read': {
      const p = parseRef(b.ref);
      const focus = b.focus ? parseRef(b.focus) : null;
      const verses = bible && p ? passageVerses(bible, p, 200) : [];
      return (
        <div>
          <Label type="read" />
          <div className="row between"><h2>{b.ref}</h2>{p && <Link className="btn small ghost" to={readerPath(p)} state={state}>Open in the reader</Link>}</div>
          {focus && <p className="small quiet">Look closely at {b.focus}.</p>}
          {!bible && <Lines n={6} />}
          <div className="passage mt">
            {verses.map((v) => {
              const inFocus = !focus || (v.id >= focus.start && v.id <= focus.end);
              return (
                <span key={v.id} className={inFocus ? '' : 'dim'}>
                  <sup className="vnum">{vVerse(v.id)}</sup>{v.text}{' '}
                </span>
              );
            })}
          </div>
        </div>
      );
    }
    case 'teach':
      return (
        <div>
          <Label type="teach" />
          <Prose text={b.text} onRef={onRef} />
          {b.media?.map((m) => (
            m.kind === 'image' ? (
              <figure key={m.fileId} style={{ margin: '12px 0' }}>
                <img src={`/api/v1/files/${m.fileId}`} alt={m.name} loading="lazy" style={{ borderRadius: 12 }} />
              </figure>
            ) : (
              <Handout key={m.fileId} media={m} />
            )
          ))}
          {!preview && b.compare && <CompareStudy id={b.compare.study} session={b.compare.session} />}
        </div>
      );
    case 'reflect':
      return (
        <div>
          <Label type="reflect" />
          <Prose text={b.prompt} onRef={onRef} />
          <SavedText rid={rid} initial={saved?.text} preview={preview} />
          <p className="tiny quiet">Only you can see what you write here.</p>
        </div>
      );
    case 'check':
      return <CheckView block={b} rid={rid} choice={saved?.choice} preview={preview} />;
    case 'memorize': {
      const p = parseRef(b.ref);
      const text = bible && p ? passageVerses(bible, p).map((v) => v.text).join(' ') : '';
      return (
        <div>
          <Label type="memorize" />
          <blockquote className="pinned"><span className="ref">{b.ref}</span>{text || '…'}</blockquote>
          <AddMemory refText={b.ref} preview={preview} />
        </div>
      );
    }
    case 'pray':
      return (
        <div>
          <Label type="pray" />
          <div className="say"><Prose text={b.prompt} onRef={onRef} /></div>
        </div>
      );
    case 'act':
      return (
        <div>
          <Label type="act" />
          <Prose text={b.prompt} onRef={onRef} />
          <label className="check card">
            <input type="checkbox" checked={!!saved?.done} disabled={preview} onChange={(e) => void putRecord('responses', rid, { studyId, s, b: i, done: e.target.checked })} />
            <span>I will do this before the next session. Tick it when it is done.</span>
          </label>
        </div>
      );
    case 'followup':
      return <FollowupView prompt={b.prompt} preview={preview} studyId={studyId} />;
  }
}

function SavedText({ rid, initial, preview }: { rid: string; initial?: string; preview?: boolean }) {
  const [text, setText] = useState(initial ?? '');
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const loaded = useRef(false);
  useEffect(() => {
    if (!loaded.current && initial !== undefined) {
      loaded.current = true;
      setText(initial);
    }
  }, [initial]);
  const [studyId, s, b] = rid.split(':');
  return (
    <>
      <textarea className="textarea mt" rows={5} value={text} placeholder="Write your answer" aria-label="Your answer" disabled={preview}
        onChange={(e) => {
          setText(e.target.value);
          setState('saving');
          clearTimeout(t.current);
          t.current = setTimeout(async () => {
            await putRecord('responses', rid, { studyId, s: Number(s), b: Number(b), text: e.target.value, at: Date.now() });
            setState('saved');
          }, 500);
        }}
      />
      <p className="tiny quiet" aria-live="polite">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : ''}</p>
    </>
  );
}

function CheckView({ block, rid, choice, preview }: { block: Extract<Block, { type: 'check' }>; rid: string; choice?: number; preview?: boolean }) {
  const { duration } = useMotionSettings();
  const [picked, setPicked] = useState<number | undefined>(choice);
  useEffect(() => setPicked(choice), [choice]);
  const [studyId, s, b] = rid.split(':');
  return (
    <div>
      <Label type="check" />
      <p style={{ fontSize: 18 }}><strong>{block.prompt}</strong></p>
      <div role="radiogroup" aria-label={block.prompt}>
        {block.options.map((o, i) => {
          const state = picked === undefined ? '' : i === block.answer ? 'right' : i === picked ? 'wrong' : '';
          return (
            <button key={i} role="radio" aria-checked={picked === i} className={`option ${state}`} disabled={picked !== undefined}
              onClick={() => {
                setPicked(i);
                if (!preview) void putRecord('responses', rid, { studyId, s: Number(s), b: Number(b), choice: i, at: Date.now() });
              }}
            >
              <CircleHelp size={18} aria-hidden style={{ opacity: 0.4 }} /> <span className="grow">{o}</span>
              {state === 'right' && <Check size={18} aria-label="Right answer" />}
            </button>
          );
        })}
      </div>
      {picked !== undefined && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="note-box mt" aria-live="polite" transition={{ duration: duration(0.2) }}>
          <strong>{picked === block.answer ? 'Yes.' : 'Not quite.'}</strong> {block.explain && <Prose text={block.explain} />}
          {picked !== block.answer && <button className="btn small ghost" onClick={() => setPicked(undefined)}>Try again</button>}
        </motion.div>
      )}
    </div>
  );
}

function AddMemory({ refText, preview }: { refText: string; preview?: boolean }) {
  const id = refText.toLowerCase().replace(/\s+/g, '-');
  const existing = useRecord('memory', id);
  if (existing) return <p className="small quiet"><Check size={14} aria-hidden /> On your memory list. Review it from My Study.</p>;
  return (
    <button className="btn" disabled={preview} onClick={() => { void putRecord('memory', id, { ref: refText, box: 0, due: Date.now(), added: Date.now() }).then(() => logFirst('memory-add')); toast('Added to your memory verses.'); }}>
      <Brain /> Add to my memory verses
    </button>
  );
}

function FollowupView({ prompt, preview, studyId }: { prompt: string; preview?: boolean; studyId: string }) {
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <div>
      <Label type="followup" />
      <Prose text={prompt} />
      {sent ? (
        <p className="small quiet"><Check size={14} aria-hidden /> Saved. It will wait for you on Home.</p>
      ) : (
        <form className="row mt" onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || preview) return;
          void putRecord('followups', newId(), { text: text.trim(), studyId, done: false, createdAt: Date.now() }).then(() => logFirst('later'));
          setSent(true);
        }}>
          <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="A question to come back to" aria-label="Your question" />
          <button className="btn" disabled={!text.trim() || preview}>Save</button>
        </form>
      )}
    </div>
  );
}

export { patchRecord };
