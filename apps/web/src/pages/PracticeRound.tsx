// A practice round: five questions from one of four small games. No timer and no lives.
// A wrong answer shows the right one with its verse, and the round goes on. Everything comes from the device, so rounds work offline.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Check, X } from 'lucide-react';
import {
  PRACTICE_GAMES, POINT_TABLE, activityId, buildRound, isRight, mergeBank, parseRefList, readerPath, type PracticeGame, type PracticeVerse, type Question,
} from '@sb/shared';
import { passageVerses, useBible, useContent } from '../lib/library';
import { allRecords } from '../lib/sync';
import { logActs, stamp } from '../lib/game';
import { BackLink, Lines, useTitle } from '../components/ui';
import { useGame, type Game } from '../components/Game';

/** Practice rounds played today. The first three each day earn points. */
export function roundsToday(game: Game) {
  return game.view.roundsToday;
}

/** The text of a reference from the Bible on this device. */
function useVerse(ref: string | undefined) {
  const { bible } = useBible();
  return useMemo(() => {
    if (!bible || !ref) return '';
    return parseRefList(ref).flatMap((p) => passageVerses(bible, p, 6)).map((v) => v.text).join(' ');
  }, [bible, ref]);
}

/** The person's own memory verses join the bank for Finish the verse and Where is it found. */
function useOwnVerses(): PracticeVerse[] | null {
  const { bible } = useBible();
  const [own, setOwn] = useState<PracticeVerse[] | null>(null);
  useEffect(() => {
    if (!bible) return;
    let live = true;
    void allRecords<{ ref: string }>('memory').then((list) => {
      if (!live) return;
      setOwn(list.map((m) => ({ ref: m.data.ref, text: parseRefList(m.data.ref).flatMap((p) => passageVerses(bible, p, 6)).map((v) => v.text).join(' ') })));
    });
    return () => {
      live = false;
    };
  }, [bible]);
  return own;
}

export function PracticeRound() {
  const { game: gameId } = useParams();
  const meta = PRACTICE_GAMES.find((g) => g.id === gameId);
  const content = useContent();
  const own = useOwnVerses();
  const game = useGame();
  const nav = useNavigate();
  const [seed, setSeed] = useState(() => `${Date.now()}`);
  useTitle(meta ? meta.name : 'Practice');

  const questions = useMemo(() => {
    if (!meta || !content) return null;
    if ((meta.id === 'finish' || meta.id === 'where') && !own) return null;
    const bank = mergeBank(content.practice ?? [], own ?? []);
    return buildRound(meta.id as PracticeGame, { glossary: content.glossary, bank }, seed);
  }, [meta, content, own, seed]);

  if (!meta) {
    return (
      <div className="page">
        <BackLink to="/me/progress">Progress</BackLink>
        <h1 className="mt">No such game</h1>
        <p><Link to="/me/progress">See the four practice games</Link></p>
      </div>
    );
  }
  if (!questions || !game) return <div className="page"><Lines /></div>;
  return <Round key={seed} meta={meta} questions={questions} game={game} onAgain={() => setSeed(`${Date.now()}`)} onDone={() => nav('/me/progress')} />;
}

function Round({ meta, questions, game, onAgain, onDone }: { meta: (typeof PRACTICE_GAMES)[number]; questions: Question[]; game: Game; onAgain: () => void; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [reply, setReply] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const [right, setRight] = useState(0);
  const [result, setResult] = useState<{ right: number; points: number | null } | null>(null);
  const q = questions[i];
  const ok = checked && isRight(q, reply);
  const order = q?.game === 'order';

  function choose(k: number) {
    if (checked) return;
    if (order) {
      setReply((r) => (r.includes(k) ? r.filter((x) => x !== k) : [...r, k]));
      return;
    }
    check([k]);
  }
  function check(r: number[]) {
    setReply(r);
    setChecked(true);
    const good = isRight(q, r);
    const total = right + (good ? 1 : 0);
    if (good) setRight(total);
    if (i === questions.length - 1) void finish(total);
  }
  async function finish(total: number) {
    const n = game.view.lastRoundToday + 1;
    const s = stamp();
    const e = await logActs([{ id: activityId.round(s.day, n), data: { ...s, n, game: meta.id, right: total, total: questions.length } }]);
    const row = POINT_TABLE[0];
    setResult({ right: total, points: e && n <= row.rounds ? Math.min(total * row.right, row.round) : null });
  }
  function next() {
    setI(i + 1);
    setReply([]);
    setChecked(false);
  }

  if (!q) {
    return (
      <div className="page practice">
        <BackLink to="/me/progress">Progress</BackLink>
        <p className="eyebrow mt">{meta.name}</p>
        <h1>{result ? `${result.right} of ${questions.length} right` : 'Round finished'}</h1>
        {game.show && result && (
          <p className="quiet">
            {result.points !== null ? `${result.points} points.` : 'Today’s three rounds that earn points are done. Play on for the practice.'}
          </p>
        )}
        <div className="row mt">
          <button className="btn primary" onClick={onAgain}>Play another round</button>
          <button className="btn ghost" onClick={onDone}>Back to Progress</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page practice">
      <BackLink to="/me/progress">Progress</BackLink>
      <div className="row between mt">
        <p className="eyebrow" style={{ margin: 0 }}>{meta.name}</p>
        <span className="small quiet" aria-live="polite">Question {i + 1} of {questions.length}</span>
      </div>
      <div className="progress mt-s" aria-hidden><i style={{ width: `${(i / questions.length) * 100}%` }} /></div>
      <h1 className={`practice-prompt ${q.game === 'words' ? 'is-word' : q.game === 'order' ? '' : 'is-verse'}`}>
        {q.game === 'words' ? <>What does <em>{q.prompt}</em> mean?</> : q.game === 'where' ? <>“{q.prompt}”</> : q.prompt}
      </h1>
      {q.game === 'where' && <p className="quiet small">Where is this verse found?</p>}
      {q.game === 'finish' && <p className="quiet small">Choose how the verse ends.</p>}
      {order && <p className="quiet small">Tap the books from first to last. Tap again to take one back.</p>}

      <div className={`answers ${order ? 'is-order' : ''}`} role="group" aria-label="Choices">
        {q.options.map((o, k) => {
          const at = reply.indexOf(k);
          const isAnswer = !order && q.answer[0] === k;
          const cls = checked && !order ? (isAnswer ? 'is-right' : reply[0] === k ? 'is-wrong' : '') : '';
          return (
            <button key={k} type="button" className={`answer ${cls} ${order && at >= 0 ? 'is-picked' : ''}`} onClick={() => choose(k)} disabled={checked}
              aria-pressed={order ? at >= 0 : undefined}>
              {order && <span className="answer-n" aria-hidden>{at >= 0 ? at + 1 : ''}</span>}
              <span>{o}</span>
              {cls === 'is-right' && <Check size={18} aria-label="Right answer" />}
              {cls === 'is-wrong' && <X size={18} aria-label="Your answer" />}
            </button>
          );
        })}
      </div>

      {order && !checked && (
        <div className="row mt">
          <button className="btn primary" disabled={reply.length !== q.options.length} onClick={() => check(reply)}>Check the order</button>
        </div>
      )}

      {checked && <Explain q={q} ok={ok} />}
      {checked && (
        <div className="row mt">
          <button className="btn primary" onClick={next} autoFocus>{i === questions.length - 1 ? 'See how you did' : 'Next question'}</button>
        </div>
      )}
    </div>
  );
}

function Explain({ q, ok }: { q: Question; ok: boolean }) {
  const text = useVerse(q.game === 'words' ? q.ref : undefined);
  const verse = q.game === 'words' ? text : q.verse;
  return (
    <div className={`explain ${ok ? 'is-right' : 'is-wrong'}`} role="status">
      <p className="explain-head">{ok ? 'Right.' : 'Not quite.'}</p>
      {q.game === 'order' ? (
        <p>{ok ? 'That is the order.' : 'The order is'} {q.answer.map((k) => q.options[k]).join(', then ')}.</p>
      ) : !ok ? (
        <p>The answer is <b>{q.options[q.answer[0]]}</b>.</p>
      ) : null}
      {q.game === 'words' && <p className="small">The word <em>{q.prompt}</em> means {q.options[q.answer[0]]}.</p>}
      {verse && q.ref && (
        <blockquote className="explain-verse">
          {verse} <Link to={readHref(q.ref)} className="ref">{q.ref}</Link>
        </blockquote>
      )}
    </div>
  );
}

function readHref(ref: string) {
  const p = parseRefList(ref)[0];
  return p ? readerPath(p.start) : '/read';
}
