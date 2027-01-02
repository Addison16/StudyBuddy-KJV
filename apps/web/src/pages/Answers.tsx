import { AhaziahStudy } from '../components/AhaziahStudy';
import { WritingsLink } from '../components/WritingsLink';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Check, Flag, MessageCircleQuestion, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { ANSWER_SOURCE_LABELS, activityId, newId, parseRef, readerPath, type AnswerDoc } from '@sb/shared';
import { librarySearchText } from '../lib/findContent';
import { del, get, post, put } from '../lib/api';
import { passageVerses, useBible, useContent } from '../lib/library';
import { useMe } from '../lib/session';
import { putRecord, useRecord } from '../lib/sync';
import { BackLink, ErrorBox, Lines, Prose, RefText, ReviewBadge, Sheet, toast, useTitle } from '../components/ui';
import { TakedownBanner } from '../components/Notices';
import { useAsk } from './Ask';
import { logActs, logFirst } from '../lib/game';

function useAnswers() {
  const content = useContent();
  // Authors and admins also get answers that were taken down, with the reason, so the copy kept for offline use is per account.
  const key = `sb-answers-${useMe().user.id}`;
  const [list, setList] = useState<AnswerDoc[] | null>(() => JSON.parse(localStorage.getItem(key) ?? 'null'));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    get<{ answers: AnswerDoc[] }>('/answers').then((r) => {
      setList(r.answers);
      localStorage.setItem(key, JSON.stringify(r.answers));
    }, () => undefined);
  }, [tick, key]);
  // A newer offline pack may link to answers missing from the last server list.
  const available = useMemo(() => {
    if (!list || !content) return list ?? content?.answers ?? null;
    const ids = new Set(list.map(a => a.id));
    return [...list, ...content.answers.filter(a => !ids.has(a.id))];
  }, [list, content]);
  return { list: available, reload: () => setTick((t) => t + 1) };
}

export function Answers() {
  useTitle('Answers');
  const me = useMe();
  const { list, reload } = useAnswers();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const query = librarySearchText(q);
  const shown = (list ?? []).filter((a) => {
    if (!query) return true;
    const extra = a.id === 'ahaziah' ? '2 Kings 8:26 Peshitta Syriac Septuagint LXX Lucianic Athaliah dynasty age'
      : a.id === 'star-of-bethlehem' ? 'Han Shu Book of Han China 5 BC comet wise men Magi NASA Adair nativity Luke 2 Micah 5:2'
      : a.deeper.study === 'jehovahs-witnesses' ? 'Jehovah Witnesses Watchtower' : '';
    return librarySearchText([a.group, a.question, a.sentence, extra, ...a.bible.map(b => b.ref), ...a.evidence.map(e => e.source)].join(' ')).includes(query);
  });
  const groups = [...new Set(shown.sort((a, b) => (a.number ?? 99) - (b.number ?? 99)).map((a) => a.group))];
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Answers</h1>
          <p>The questions people ask most about the faith, answered from Scripture first, "with meekness and fear" (1 Peter 3:15).</p>
        </div>
        {(me.user.role === 'admin' || me.user.trusted) && <button className="btn" onClick={() => setAdding(true)}><Plus /> Add a question</button>}
      </div>
      <input className="input" type="search" placeholder="Find a question" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a question" />
      {!list && <Lines />}
      {list && !list.length && <p className="quiet mt">The answers are still being written.</p>}
      {groups.map((g) => (
        <section key={g} className="section">
          <h2>{g}</h2>
          <ul className="list">
            {shown.filter((a) => a.group === g).map((a) => (
              <li key={a.id}>
                <Link className="list-item" to={`/answers/${a.id}`}>
                  <MessageCircleQuestion size={20} aria-hidden style={{ color: 'var(--accent)', flex: 'none' }} />
                  <span className="grow">
                    <strong>{a.question}</strong>
                    <br />
                    <span className="small quiet">{a.sentence}</span>
                  </span>
                  {a.live === false && <span className="badge down">Taken down</span>}
                  {a.status === 'reviewed' && <ReviewBadge status="reviewed" />}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a question" wide>
        <AnswerForm onDone={() => { setAdding(false); reload(); }} />
      </Sheet>
    </div>
  );
}

function SourceList({ title, items }: { title: string; items: AnswerDoc['evidence'] }) {
  if (!items.length) return null;
  return (
    <section className="answer-part">
      <h2>{title}</h2>
      {items.map((e, i) => (
        <div key={i} className="answer-evidence">
          <div className="grow small">
            <p><RefText text={e.claim} /></p>
            {e.url ? <a href={e.url} target="_blank" rel="noreferrer">{e.source}</a> : <span className="quiet">{e.source}</span>}
          </div>
        </div>
      ))}
    </section>
  );
}

export function AnswerPage() {
  const { id } = useParams();
  const me = useMe();
  const navigate = useNavigate();
  const { list, reload } = useAnswers();
  const content = useContent();
  const { bible } = useBible();
  const ask = useAsk();
  const [editing, setEditing] = useState(false);
  const a = list?.find((x) => x.id === id);
  const saved = useRecord('bookmarks', `answer:${id}`);
  useTitle(a?.question ?? 'Answer');
  if (!list) return <div className="page"><Lines /></div>;
  if (!a) return <div className="page"><p>That answer was not found.</p><Link to="/answers">All answers</Link></div>;
  const study = a.deeper.study ? content?.studies.find((s) => s.id === a.deeper.study) : undefined;
  const session = study && a.deeper.session ? study.sessions[a.deeper.session - 1] : undefined;
  const mine = a.origin === 'user' && (me.user.role === 'admin' || a.authorId === me.user.id);
  const teachings = a.evidence.filter(e => e.label === 'Teaching');
  const commentary = a.evidence.filter(e => e.label === 'Commentary');
  const evidence = a.evidence.filter(e => e.label !== 'Teaching' && e.label !== 'Commentary');

  return (
    <div className="page">
      <BackLink to="/answers">Answers</BackLink>
      <TakedownBanner takedown={a.takedown} live={a.live !== false} mine={a.authorId === me.user.id} />
      <div className="hero">
        <div className="row wrap"><span className="badge">{a.group}</span><ReviewBadge status={a.status} by={a.reviewedBy} at={a.reviewedAt} /></div>
        <h1>{a.question}</h1>
        {a.origin === 'user' && <p className="small quiet">Written by {a.author}</p>}
      </div>
      <p className="sentence">{a.sentence}</p>
      <div className="row wrap">
        <Link className="btn primary" to={`/answers/${a.id}/practice`}>Practice answering</Link>
        <button className="btn ghost" onClick={() => { void putRecord('bookmarks', `answer:${a.id}`, { answer: a.id, title: a.question, createdAt: Date.now() }); toast('Saved to My Study.'); }} disabled={!!saved}>
          <Check /> {saved ? 'Saved' : 'Save'}
        </button>
        <button className="btn ghost" onClick={() => { void putRecord('followups', newId(), { text: `Think more about: ${a.question}`, answerId: a.id, done: false, createdAt: Date.now() }).then(() => logFirst('later')); toast('Saved for later on Home.'); }}>
          <Flag /> Follow up
        </button>
        {me.ai.mode !== 'off' && <button className="btn ghost" onClick={() => ask.open({ answerId: a.id, prompt: `I have a follow-up question about "${a.question}": ` })}><Sparkles /> Ask</button>}
        {mine && <button className="btn ghost" onClick={() => setEditing(true)}><Pencil /> Edit</button>}
        {mine && <button className="btn ghost danger" onClick={async () => { if (confirm('Delete this question?')) { await del(`/answers/${a.id}`); reload(); navigate('/answers'); } }}><Trash2 /> Delete</button>}
        {me.user.role === 'admin' && (
          <button className="btn ghost" onClick={async () => { await post(`/review/answer/${a.id}`, { status: a.status === 'reviewed' ? 'draft' : 'reviewed' }); reload(); }}>
            <Check /> {a.status === 'reviewed' ? 'Mark as draft' : 'Mark as reviewed'}
          </button>
        )}
      </div>

      <SourceList title="Published teaching" items={teachings} />
      <section className="answer-part">
        <h2>What the Bible says</h2>
        {a.bible.map((b) => {
          const p = parseRef(b.ref);
          const text = bible && p ? passageVerses(bible, p, 6).map((v) => v.text).join(' ') : '';
          return (
            <div key={b.ref} className="mb">
              <blockquote className="pinned" style={{ marginBottom: 8 }}>
                <Link className="ref" state={{ lookup: true }} to={p ? readerPath(p) : '/read'}>{b.ref}</Link>
                {text}{p && p.end - p.start > 5 && ' …'}
              </blockquote>
              <p className="small"><RefText text={b.note} /></p>
            </div>
          );
        })}
      </section>
      {a.id === 'ahaziah' && a.origin !== 'user' && <>
        <AhaziahStudy />
        {content?.studies.some(s => s.id === 'ruckman-kings') && (
          <Link to="/studies/ruckman-kings/session/7">Study Dr. Peter S. Ruckman’s explanation of the two ages</Link>
        )}
      </>}
      {a.id === 'contradictions' && <Link to="/answers/ahaziah">Case study · Was Ahaziah 22 or 42?</Link>}
      {a.id === 'did-jesus-exist' && <Link to="/answers/star-of-bethlehem">Could a comet explain the Star of Bethlehem?</Link>}
      {a.id === 'trinity' && content?.studies.some(s => s.id === 'jehovahs-witnesses') && (
        <Link to="/studies/jehovahs-witnesses">Compare the Trinity with the teachings of Jehovah’s Witnesses</Link>
      )}
      {!!a.thinking.length && (
        <section className="answer-part">
          <h2>{a.group === 'Comparing beliefs' ? 'Why we disagree' : 'Thinking it through'}</h2>
          <ol className="steps">{a.thinking.map((t, i) => <li key={i}><RefText text={t} /></li>)}</ol>
        </section>
      )}
      {!!evidence.length && (
        <section className="answer-part">
          <h2>The evidence</h2>
          <p className="tiny quiet">Established: accepted across the field, including by scholars who are not Christians. Majority view: held by most specialists, with notable dissent. Debated: specialists are divided.</p>
          {evidence.map((e, i) => (
            <div key={i} className="answer-evidence">
              <span className={`badge ${e.label === 'Established' ? 'reviewed' : e.label === 'Debated' ? 'draft' : ''}`}>{e.label}</span>
              <div className="grow small">
                {e.claim}
                <div className="tiny quiet">Source: {e.url ? <a href={e.url} target="_blank" rel="noreferrer">{e.source}</a> : e.source}</div>
              </div>
            </div>
          ))}
        </section>
      )}
      <SourceList title="Commentary" items={commentary} />
      {!!a.pushbacks.length && (
        <section className="answer-part">
          <h2>Common pushbacks</h2>
          {a.pushbacks.map((p, i) => (
            <details key={i} className="push">
              <summary>{p.objection}</summary>
              <div className="small"><Prose text={p.reply} /></div>
            </details>
          ))}
        </section>
      )}
      {a.differ && (
        <section className="answer-part">
          <h2>Where Christians differ</h2>
          <Prose text={a.differ} />
        </section>
      )}
      <section className="answer-part">
        <h2>How to say it</h2>
        <div className="say"><RefText text={a.say} /></div>
      </section>
      <section className="answer-part">
        <h2>Go deeper</h2>
        {a.id === 'star-of-bethlehem' && <p className="mb"><Link to="/timeline?view=documents&q=Han%20Shu">See the Chinese record on the timeline</Link></p>}
        {a.id === "canon" && <WritingsLink />}
        {study && <Link className="card link mb" to={`/studies/${study.id}${session ? '/session/' + a.deeper.session : ''}`}>
          <p className="eyebrow">{session ? `${study.title} · Session ${a.deeper.session}` : 'Study'}</p>
          <strong>{session?.title ?? study.title}</strong>
        </Link>}
        {!!a.deeper.read?.length && <p>Read <RefText text={a.deeper.read.join('; ')} /></p>}
        {!!a.deeper.further?.length && <ul className="small">{a.deeper.further.map((f) => <li key={f}>{f}</li>)}</ul>}
      </section>
      <Sheet open={editing} onClose={() => setEditing(false)} title="Edit question" wide>
        <AnswerForm existing={a} onDone={() => { setEditing(false); reload(); }} />
      </Sheet>
    </div>
  );
}

export function Practice() {
  const { id } = useParams();
  const { list } = useAnswers();
  const a = list?.find((x) => x.id === id);
  const saved = useRecord<{ text: string; at: number }>('practice', id);
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (saved?.text && !text) setText(saved.text);
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  useTitle('Practice');
  if (!a) return <div className="page"><Lines /></div>;
  return (
    <div className="page">
      <BackLink to={`/answers/${a.id}`}>The answer</BackLink>
      <p className="eyebrow mt">Practice</p>
      <h1>{a.question}</h1>
      <p className="quiet mt">Imagine a friend has just asked you this. Write how you would answer in a few sentences, then compare.</p>
      <textarea className="textarea mt" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer" aria-label="Your answer" />
      <div className="row mt">
        <button className="btn primary" onClick={() => {
          setShown(true);
          const at = Date.now();
          void putRecord('practice', a.id, { text, at }).then(() => logActs([{ id: activityId.answer(a.id), data: { answer: a.id, at } }]));
        }} disabled={!text.trim()}>Compare</button>
        {saved && <span className="small quiet">Last practised {new Date(saved.at).toLocaleDateString()}</span>}
      </div>
      {shown && (
        <div className="stack mt-l">
          <h2>Key points to compare</h2>
          <p className="sentence">{a.sentence}</p>
          <ol className="steps">{a.thinking.map((t, i) => <li key={i}><RefText text={t} /></li>)}</ol>
          <h3>Did you use Scripture?</h3>
          <p className="small"><RefText text={a.bible.map((b) => b.ref).join('; ')} /></p>
          <h3>A gentle way to say it</h3>
          <div className="say"><RefText text={a.say} /></div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the question deep-dive form (template 12)

function AnswerForm({ existing, onDone }: { existing?: AnswerDoc; onDone: () => void }) {
  const { list } = useAnswers();
  const groups = useMemo(() => [...new Set((list ?? []).map((a) => a.group))], [list]);
  const [f, setF] = useState(() => ({
    group: existing?.group ?? groups[0] ?? 'Other questions',
    question: existing?.question ?? '',
    sentence: existing?.sentence ?? '',
    bible: existing?.bible.map((b) => `${b.ref} | ${b.note}`).join('\n') ?? '',
    thinking: existing?.thinking.join('\n') ?? '',
    evidence: existing?.evidence.map((e) => [e.label, e.claim, e.source, e.url].filter(Boolean).join(' | ')).join('\n') ?? '',
    pushbacks: existing?.pushbacks.map((p) => `${p.objection}\n${p.reply}`).join('\n\n') ?? '',
    differ: existing?.differ ?? '',
    say: existing?.say ?? '',
    read: existing?.deeper.read?.join('; ') ?? '',
  }));
  const [error, setError] = useState<unknown>();
  const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  async function save() {
    setError(undefined);
    try {
      const answer = {
        group: f.group, question: f.question, sentence: f.sentence,
        bible: lines(f.bible).map((l) => { const [ref, ...n] = l.split('|'); return { ref: ref.trim(), note: n.join('|').trim() }; }),
        thinking: lines(f.thinking),
        evidence: lines(f.evidence).map((l) => { const [label, claim, source, url] = l.split('|').map((x) => x.trim()); return { label, claim, source: source ?? '', ...(url ? { url } : {}) }; }),
        pushbacks: f.pushbacks.split(/\n\s*\n/).map((blk) => { const [o, ...r] = blk.trim().split('\n'); return { objection: o?.trim() ?? '', reply: r.join(' ').trim() }; }).filter((p) => p.objection),
        differ: f.differ || undefined, say: f.say,
        deeper: { read: f.read.split(';').map((x) => x.trim()).filter(Boolean) },
      };
      if (existing) await put(`/answers/${existing.id}`, { answer });
      else await post('/answers', { answer });
      toast('Saved. It shows as Draft until the admin reviews it.');
      onDone();
    } catch (e) {
      setError(e);
    }
  }
  const area = (k: keyof typeof f, label: string, hint: string, rows = 4) => (
    <label className="field"><span>{label}</span><textarea className="textarea" rows={rows} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /><small>{hint}</small></label>
  );
  return (
    <div className="stack">
      <label className="field"><span>Group</span><input className="input" list="answer-groups" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} /><datalist id="answer-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist></label>
      <label className="field"><span>The question</span><input className="input" value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} placeholder="Worded the way people really ask it" /></label>
      {area('sentence', 'In a sentence', 'The answer in under 30 words.', 2)}
      {area('bible', 'What the Bible says', 'One passage per line: Reference | why it matters. Only give the reference; the KJV text is shown for you.', 5)}
      {area('thinking', 'Thinking it through', 'One step of the reasoning per line.', 5)}
      {area('evidence', 'Sources', `Use one line per source (label | claim | source | optional link). Choose a label from ${ANSWER_SOURCE_LABELS.join(', ')}.`, 4)}
      {area('pushbacks', 'Common pushbacks', 'The objection on one line, the reply below it. A blank line between pushbacks.', 6)}
      {area('differ', 'Where Christians differ', 'Each view in words its own holders would accept.', 3)}
      {area('say', 'How to say it', 'A short spoken version.', 3)}
      <label className="field"><span>Go deeper: passages to read</span><input className="input" value={f.read} onChange={(e) => setF({ ...f, read: e.target.value })} placeholder="John 20; 1 Corinthians 15" /></label>
      <ErrorBox error={error} />
      <button className="btn primary" onClick={() => void save()} disabled={!f.question.trim() || !f.sentence.trim()}>Save question</button>
    </div>
  );
}
