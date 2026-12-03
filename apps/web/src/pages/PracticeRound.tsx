// A practice round: five questions from one of four small games. No timer and no lives.
// A wrong answer shows the right one with its verse, and the round goes on. Questions are cut on the device
// from the Bible text and the built-in content it already holds, so rounds work offline.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Check, X } from 'lucide-react';
import {
  PRACTICE_GAMES, activityId, bookByNumber, makeRound, nextRoundNumber, parseRefList, readerPath, roundPoints, roundRng, SCORED_ROUNDS,
  type GlossaryEntry, type PoolPassage, type PracticeGame, type RoundQuestion,
} from '@sb/shared';
import { passageVerses, useBible, useContent } from '../lib/library';
import { allRecords } from '../lib/sync';
import { holdCards, logActs, stamp } from '../lib/game';
import { BackLink, Lines, useTitle } from '../components/ui';
import { useGame, type Game } from '../components/Game';

/** Practice rounds played today. The first three each day earn points. */
export function roundsToday(game: Game) {
  return game.view.roundsToday;
}

function versesOf(bible: NonNullable<ReturnType<typeof useBible>['bible']>, ref: string): string[] {
  return parseRefList(ref).flatMap((p) => passageVerses(bible, p, 12)).map((v) => v.text);
}

/** The verse pool: the built-in passages and the person's own memory verses, marked as theirs. */
function usePool(): PoolPassage[] | null {
  const { bible } = useBible();
  const content = useContent();
  const [pool, setPool] = useState<PoolPassage[] | null>(null);
  useEffect(() => {
    if (!bible || !content) return;
    let live = true;
    void allRecords<{ ref: string }>('memory').then((cards) => {
      if (!live) return;
      const mine = new Set(cards.map((c) => c.data.ref));
      // Content cached before practice rounds has no passages yet: build them from its memory sets and verses of the day.
      const builtIn = content.practice ?? [...new Set([...content.memorySets.flatMap((m) => m.refs), ...content.verseOfDay])]
        .map((ref) => ({ ref, verses: versesOf(bible, ref) }))
        .filter((p) => p.verses.length);
      const list: PoolPassage[] = builtIn.map((p) => ({ ...p, mine: mine.has(p.ref) }));
      for (const ref of mine) {
        if (list.some((p) => p.ref === ref)) continue;
        const verses = versesOf(bible, ref);
        if (verses.length) list.push({ ref, verses, mine: true });
      }
      setPool(list);
    });
    return () => {
      live = false;
    };
  }, [bible, content]);
  return pool;
}

export function PracticeRound() {
  const { game: gameId } = useParams();
  const meta = PRACTICE_GAMES.find((g) => g.id === gameId);
  const content = useContent();
  const pool = usePool();
  const game = useGame();
  const nav = useNavigate();
  const [seed, setSeed] = useState(() => Date.now() >>> 0);
  useTitle(meta ? meta.name : 'Practice');
  const glossary = useMemo<GlossaryEntry[]>(() => (content?.glossary ?? []).map((g) => [g.word, g.meaning, g.ref]), [content]);
  // The words met are read once when the round starts, so meeting a word mid-round does not rebuild it.
  const met = useMemo(() => [...(game?.view.wordsMet ?? [])], [seed, !!game]); // eslint-disable-line react-hooks/exhaustive-deps

  const questions = useMemo(() => {
    if (!meta || !content || !pool || !game) return null;
    return makeRound(meta.id as PracticeGame, { glossary, pool, met }, roundRng(seed));
  }, [meta, content, pool, glossary, met, seed, !!game]); // eslint-disable-line react-hooks/exhaustive-deps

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
  return <Round key={`${meta.id}:${seed}`} meta={meta} questions={questions} game={game} onAgain={() => setSeed((Date.now() + 1) >>> 0)} onDone={() => nav('/me/progress')} />;
}

function Round({ meta, questions, game, onAgain, onDone }: { meta: (typeof PRACTICE_GAMES)[number]; questions: RoundQuestion[]; game: Game; onAgain: () => void; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [placed, setPlaced] = useState<number[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [right, setRight] = useState(0);
  const [result, setResult] = useState<{ right: number; points: number | null } | null>(null);
  const q = questions[i];
  // A level or seal earned at the fifth answer waits for the results, so it never covers a question.
  const release = useRef<() => void>(undefined);
  useEffect(() => {
    const r = holdCards();
    release.current = r;
    return r;
  }, []);
  useEffect(() => {
    if (!q) release.current?.();
  }, [q]);
  const ok = checked && !!q && (q.game === 'order' ? placed.join() === q.right.join() : chosen === q.answer);

  function check(good: boolean) {
    setChecked(true);
    const total = right + (good ? 1 : 0);
    setRight(total);
    // A round counts when its fifth answer is given. One left early is not counted.
    if (i === questions.length - 1) void finish(total);
  }
  async function finish(total: number) {
    const s = stamp();
    const ids = (await allRecords('activity')).map((r) => r.id).filter((id) => id.startsWith(`p:${s.day}:`));
    const n = nextRoundNumber(s.day, ids);
    if (n === null) return setResult({ right: total, points: null });
    await logActs([{ id: activityId.round(s.day, n), data: { ...s, game: meta.id, right: total } }]);
    setResult({ right: total, points: n <= SCORED_ROUNDS ? roundPoints(total) : null });
  }
  function next() {
    setI(i + 1);
    setPlaced([]);
    setChosen(null);
    setChecked(false);
  }

  if (!q) {
    return (
      <div className="page practice">
        <BackLink to="/me/progress">Progress</BackLink>
        <p className="eyebrow mt">{meta.name}</p>
        <h1>{right} of {questions.length} right</h1>
        {game.show && (
          <p className="quiet">
            {result?.points != null ? `${result.points} points.` : result ? 'Today’s three rounds that earn points are done. Play on for the practice.' : ''}
          </p>
        )}
        <div className="row wrap mt">
          <button className="btn primary" onClick={onAgain}>Play another round</button>
          <button className="btn ghost" onClick={onDone}>Back to Progress</button>
        </div>
      </div>
    );
  }

  const nameOf = (n: number) => bookByNumber(n)?.name ?? String(n);
  return (
    <div className="page practice">
      <BackLink to="/me/progress">Progress</BackLink>
      <div className="row between mt">
        <p className="eyebrow" style={{ margin: 0 }}>{meta.name}</p>
        <span className="small quiet" aria-live="polite">Question {i + 1} of {questions.length}</span>
      </div>
      <div className="progress mt-s" aria-hidden><i style={{ width: `${(i / questions.length) * 100}%` }} /></div>

      {q.game === 'words' && <h1 className="practice-prompt is-word">What does <em>{q.word}</em> mean?</h1>}
      {q.game === 'order' && <h1 className="practice-prompt">Put these books in Bible order.</h1>}
      {q.game === 'finish' && <h1 className="practice-prompt is-verse">{q.stem} …</h1>}
      {q.game === 'where' && <h1 className="practice-prompt is-verse">“{q.text}”</h1>}
      <p className="quiet small">
        {q.game === 'order' ? 'Tap the four books from first to last. Tap one again to take it back.' : q.game === 'finish' ? 'Choose how the verse ends.' : q.game === 'where' ? 'Where is this found?' : 'Choose its plain meaning.'}
      </p>

      {q.game === 'order' ? (
        <div className="answers is-order" role="group" aria-label="Books">
          {q.books.map((n) => {
            const at = placed.indexOf(n);
            return (
              <button key={n} type="button" className={`answer ${at >= 0 ? 'is-picked' : ''}`} disabled={checked} aria-pressed={at >= 0}
                aria-label={`${nameOf(n)}${at >= 0 ? `, placed ${at + 1}` : ''}`}
                onClick={() => setPlaced((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]))}>
                <span className="answer-n" aria-hidden>{at >= 0 ? at + 1 : ''}</span>
                <span>{nameOf(n)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="answers" role="group" aria-label="Choices">
          {q.choices.map((c, k) => {
            const cls = checked ? (k === q.answer ? 'is-right' : k === chosen ? 'is-wrong' : '') : '';
            return (
              <button key={k} type="button" className={`answer ${cls}`} disabled={checked} onClick={() => { setChosen(k); check(k === q.answer); }}>
                <span>{c}</span>
                {cls === 'is-right' && <Check size={18} aria-label="The right answer" />}
                {cls === 'is-wrong' && <X size={18} aria-label="Your answer" />}
              </button>
            );
          })}
        </div>
      )}

      {q.game === 'order' && !checked && (
        <div className="row mt">
          <button className="btn primary" disabled={placed.length !== q.books.length} onClick={() => check(placed.join() === q.right.join())}>Check the order</button>
        </div>
      )}
      {checked && <Explain q={q} ok={ok} nameOf={nameOf} />}
      {checked && (
        <div className="row mt">
          <button className="btn primary" onClick={next} autoFocus>{i === questions.length - 1 ? 'See how you did' : 'Next question'}</button>
        </div>
      )}
    </div>
  );
}

/** The right answer with its verse, and a link to open it in the reader. */
function Explain({ q, ok, nameOf }: { q: RoundQuestion; ok: boolean; nameOf: (n: number) => string }) {
  const { bible } = useBible();
  const ref = q.game === 'words' ? q.ref : q.game === 'finish' ? q.ref : q.game === 'where' ? q.right : undefined;
  const verse = useMemo(() => (bible && ref ? versesOf(bible, ref).join(' ') : ''), [bible, ref]);
  const p = ref ? parseRefList(ref)[0] : undefined;
  return (
    <div className={`explain ${ok ? 'is-right' : 'is-wrong'}`} role="status">
      <p className="explain-head">{ok ? 'Right.' : 'Not quite.'}</p>
      {q.game === 'order' && <p>{ok ? 'That is the order:' : 'The order is'} {q.right.map(nameOf).join(', then ')}.</p>}
      {q.game === 'words' && <p><em>{q.word}</em> means {q.right}.</p>}
      {q.game !== 'order' && q.game !== 'words' && !ok && <p>The answer: <b>{q.right}</b></p>}
      {verse && ref && (
        <blockquote className="explain-verse">
          {verse} {p ? <Link to={readerPath(p.start)} className="ref">{ref}</Link> : <span className="ref">{ref}</span>}
        </blockquote>
      )}
    </div>
  );
}
