// My Study, Progress: the tree, the numbers, this week, the seals, the Bible as 66 tiles, the word book and practice.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Check } from 'lucide-react';
import {
  BOOKS, BOOK_BY_ID, FAMILIES, INCREASE, LANDMARKS, PRACTICE_GAMES, SEALS, activityId, type Book, type SealDef,
} from '@sb/shared';
import { useContent } from '../lib/library';
import { useMe } from '../lib/session';
import { loadGroup, useGroup } from '../lib/group';
import { deleteRecord } from '../lib/sync';
import { logActs } from '../lib/game';
import { Sheet, toast } from '../components/ui';
import { LevelBar, SealIcon, TreeView, WeekDots, familyName, treeLabel, useGame, weekNote } from '../components/Game';
import { roundsToday } from './PracticeRound';

export function Progress() {
  const game = useGame();
  const me = useMe();
  if (!game) return null;
  if (!game.show) {
    return (
      <div className="stack">
        <div className="note-box">
          {game.serverOn ? <>Levels and achievements are off. You can turn them on in <Link to="/settings?tab=levels">Settings</Link>.</> : 'Levels and achievements are turned off on this server.'}
          {' '}Your reading still marks chapters read and ticks plan days.
        </div>
        <BibleMap />
      </div>
    );
  }
  const v = game.view;
  return (
    <div className="progress-page">
      <section className="card tree-card big" aria-label="Your tree">
        <div className="tree-top">
          <TreeView seed={game.seed} level={v.level} progress={v.progress} fruit={v.books} label={treeLabel(v)} />
          <LevelBar view={v} />
        </div>
        <dl className="stats">
          <div><dt>Points</dt><dd>{v.points.toLocaleString()}</dd></div>
          <div><dt>Chapters</dt><dd>{v.chapters.toLocaleString()}</dd></div>
          <div><dt>Books</dt><dd>{v.books}</dd></div>
          <div><dt>Days in the Word</dt><dd>{v.days.toLocaleString()}</dd></div>
        </dl>
        <p className="increase">{INCREASE.lead} “{INCREASE.verse}” {INCREASE.ref}</p>
      </section>

      <section className="card week-card" aria-labelledby="week-h">
        <h2 id="week-h">This week</h2>
        <WeekDots view={v} />
        <p className="small" style={{ margin: 0 }}>{weekNote(v)}</p>
        <dl className="stats three">
          <div><dt>Weeks kept in a row</dt><dd>{v.week.run}</dd></div>
          <div><dt>Best run of weeks</dt><dd>{v.week.best}</dd></div>
          <div><dt>Daily goals met</dt><dd>{v.goals.toLocaleString()}</dd></div>
        </dl>
        <p className="tiny quiet" style={{ margin: 0 }}>
          {game.prefs.goal ? `Your daily goal is ${game.prefs.goal} ${game.prefs.goal === 1 ? 'chapter' : 'chapters'}. ${v.goalMetToday ? 'Met today.' : `${v.todayChapters} read today.`}` : 'No daily goal is set.'}{' '}
          <Link to="/settings?tab=levels">Change it</Link>
        </p>
      </section>

      {me.server.together && <GroupCard />}
      <Seals />
      <BibleMap />
      <WordBook />
      <PracticeList />
    </div>
  );
}

// ---------------------------------------------------------------- the group page

function GroupCard() {
  const game = useGame()!;
  const { group } = useGroup();
  useEffect(() => {
    void loadGroup();
  }, []);
  const g = group?.goal;
  return (
    <Link to="/group" className="card link together-goal mt">
      <p className="eyebrow" style={{ margin: 0 }}>Group</p>
      {g ? (
        <>
          <h3 style={{ margin: 0 }}>{g.name}</h3>
          <div className="level-bar" aria-hidden><i style={{ width: `${Math.min(1, g.total / g.target) * 100}%` }} /></div>
          <p className="small quiet" style={{ margin: 0 }}>{g.total.toLocaleString()} of {g.target.toLocaleString()} chapters read together</p>
        </>
      ) : (
        <p className="small quiet" style={{ margin: 0 }}>{game.prefs.joined ? 'See who has joined.' : 'Read together toward a shared goal. Joining is your choice.'}</p>
      )}
    </Link>
  );
}

// ---------------------------------------------------------------- the wall of seals

function Seals() {
  const game = useGame()!;
  const [picked, setPicked] = useState<string | null>(null);
  const total = SEALS.filter((z) => game.earned.has(z.id)).length;
  return (
    <section className="section" aria-labelledby="seals-h">
      <div className="section-head"><h2 id="seals-h">Achievements</h2><span className="small quiet">{total} of {SEALS.length} seals</span></div>
      <div className="families">
        {FAMILIES.map((f) => {
          const list = SEALS.filter((z) => z.fam === f.id && !z.book);
          const got = SEALS.filter((z) => z.fam === f.id && game.earned.has(z.id)).length;
          const groups: { name: string; seals: SealDef[] }[] = [];
          for (const z of list) {
            const g = groups[groups.length - 1];
            if (!g || g.name !== z.group) groups.push({ name: z.group, seals: [z] });
            else g.seals.push(z);
          }
          const sel = picked && SEALS.find((z) => z.id === picked && z.fam === f.id);
          return (
            <div key={f.id} className="family">
              <div className="family-head"><h3>{f.name}</h3><span>{got} of {f.count}</span></div>
              <div className="seal-groups">
                {groups.map((g, gi) => (
                  <div key={gi} className="seal-group">
                    {g.name && <span className="group-cap">{g.name}</span>}
                    <div className="seal-flow">
                      {g.seals.map((z) => {
                        const earned = game.earned.has(z.id);
                        return (
                          <button key={z.id} type="button" className="seal-btn" aria-pressed={picked === z.id} onClick={() => setPicked(picked === z.id ? null : z.id)}
                            aria-label={z.hidden && !earned ? `A hidden seal in ${f.name}` : `${z.name}, ${earned ? 'earned' : 'not earned yet'}`}>
                            <SealIcon seal={z} earned={earned} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              {f.id === 'books' && <p className="family-note">The 66 book seals are the tiles of the Bible, below.</p>}
              {sel && <p className="detail" aria-live="polite">{sealDetail(sel, game.earned.has(sel.id), game.awards.get(sel.id), game.view.laps)}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function sealDetail(z: SealDef, earned: boolean, at: number | undefined, laps: number) {
  if (z.hidden && !earned) {
    return <><b>Hidden.</b> {z.fam === 'landmarks' ? 'A landmark waits here. You find it by reading.' : 'You find this one by reading.'}</>;
  }
  const lm = LANDMARKS.find((l) => l.id === z.id);
  return (
    <>
      <b>{z.name}.</b> {lm ? `${lm.passage}. ` : ''}{z.how}
      {earned && at ? ` Earned on ${new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.` : earned ? ' Earned.' : ''}
      {z.id === 'col-bible' && laps > 0 ? ` Times through: ${laps}.` : ''}
    </>
  );
}

// ---------------------------------------------------------------- the Bible as 66 tiles

const GROUPS: [string, string, string, string][] = [
  ['OT', 'The Law', 'GEN', 'DEU'], ['OT', 'The History', 'JOS', 'EST'], ['OT', 'The Poetry', 'JOB', 'SNG'], ['OT', 'The Prophets', 'ISA', 'MAL'],
  ['NT', 'The Four Gospels', 'MAT', 'JHN'], ['NT', 'Acts', 'ACT', 'ACT'], ['NT', 'The Letters', 'ROM', 'JUD'], ['NT', 'Revelation', 'REV', 'REV'],
];

export function BibleMap() {
  const game = useGame()!;
  const [book, setBook] = useState<Book | null>(null);
  const v = game.view;
  const books = (from: string, to: string) => BOOKS.slice(BOOK_BY_ID[from].n - 1, BOOK_BY_ID[to].n);
  return (
    <section className="section" aria-labelledby="bible-h">
      <div className="section-head"><h2 id="bible-h">The Bible</h2><span className="small quiet">{v.books} of 66 books finished</span></div>
      <div className="testaments">
        {(['OT', 'NT'] as const).map((t) => (
          <div key={t} className="testament">
            <h3>{t === 'OT' ? 'Old Testament' : 'New Testament'}</h3>
            {GROUPS.filter((g) => g[0] === t).map(([, name, from, to]) => (
              <div key={name} className="tile-group">
                <p>{name}</p>
                <div className="tiles">
                  {books(from, to).map((b) => {
                    const row = v.map[b.id];
                    const n = row.filter(Boolean).length;
                    const done = v.finished.has(b.id);
                    return (
                      <button key={b.id} type="button" className={`tile ${done ? 'is-done' : ''}`} style={{ '--p': (n / b.chapters).toFixed(3) } as React.CSSProperties}
                        onClick={() => setBook(b)} aria-label={`${b.short === b.name ? b.name : `${b.short}, ${b.name}`}, ${n} of ${b.chapters} chapters read${done ? ', finished' : ''}`}>
                        {b.short}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="tiny quiet">Tap a book to see its chapters, or to mark reading you did away from the app.</p>
      <Sheet open={!!book} onClose={() => setBook(null)} title={book?.name ?? ''} wide>
        {book && <BookChapters book={book} />}
      </Sheet>
    </section>
  );
}

/** One book's chapters. Chapters read elsewhere can be marked by hand: they fill the map and book seals, and earn no points. */
function BookChapters({ book }: { book: Book }) {
  const game = useGame()!;
  const row = game.view.map[book.id];
  const read = row.filter((x) => x === 2).length;
  const marked = row.filter((x) => x === 1).length;
  async function mark(chs: number[]) {
    const at = Date.now();
    const e = await logActs(chs.map((ch) => ({ id: activityId.mark(book.id, ch), data: { book: book.id, ch, at } })));
    if (e && game.show && !e.seals.length) toast(chs.length === 1 ? 'Marked as read.' : `${chs.length} chapters marked as read.`);
  }
  async function unmark(ch: number) {
    await deleteRecord('activity', activityId.mark(book.id, ch));
    toast(`${book.name} ${ch} unmarked.`, { label: 'Undo', run: () => void mark([ch]) });
  }
  return (
    <div className="stack">
      <p className="small quiet" style={{ margin: 0 }}>
        {read} read in the app{marked ? `, ${marked} marked by hand` : ''}, of {book.chapters} {book.chapters === 1 ? 'chapter' : 'chapters'}.
      </p>
      <div className="picker-chapters read-grid">
        {row.map((state, i) => (
          <button key={i} type="button" className={state === 2 ? 'is-read' : state === 1 ? 'is-marked' : ''} aria-pressed={state > 0}
            disabled={state === 2}
            aria-label={`Chapter ${i + 1}: ${state === 2 ? 'read in the app' : state === 1 ? 'marked by hand. Tap to unmark' : 'not read. Tap to mark it read'}`}
            onClick={() => (state === 1 ? void unmark(i + 1) : void mark([i + 1]))}>
            {state ? <Check size={14} aria-hidden /> : null}{i + 1}
          </button>
        ))}
      </div>
      <div className="row wrap">
        {row.some((x) => x === 0) && <button className="btn small" onClick={() => void mark(row.map((x, i) => (x === 0 ? i + 1 : 0)).filter(Boolean))}>Mark the whole book read</button>}
        <Link className="btn small ghost" to={`/read/${book.slug}/1`}>Read {book.name}</Link>
      </div>
      <p className="tiny quiet" style={{ margin: 0 }}>Solid chapters were read in the app. Outlined ones were marked by hand. Marks by hand fill the map and the book seals, and earn no points.</p>
    </div>
  );
}

// ---------------------------------------------------------------- the word book

function WordBook() {
  const game = useGame()!;
  const content = useContent();
  const met = useMemo(() => (content?.glossary ?? []).filter((g) => game.view.wordsMet.has(g.word)), [content, game.view.wordsMet]);
  const total = content?.glossary.length ?? 0;
  return (
    <section className="section" aria-labelledby="words-h">
      <div className="section-head"><h2 id="words-h">Word book</h2><span className="small quiet">{met.length} of {total} old words met</span></div>
      {met.length === 0 ? (
        <p className="quiet small">Old words you look up in the word helper are kept here with their plain meaning. In the reader, tap a verse, then Words.</p>
      ) : (
        <details className="word-book">
          <summary>Show the {met.length} {met.length === 1 ? 'word' : 'words'} you have met</summary>
          <dl>
            {met.map((g) => (
              <div key={g.word}><dt>{g.word}</dt><dd>{g.meaning}</dd></div>
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- practice

function PracticeList() {
  const game = useGame()!;
  const today = roundsToday(game);
  return (
    <section className="section" aria-labelledby="practice-h">
      <div className="section-head"><h2 id="practice-h">Practice</h2><span className="small quiet">{Math.min(today, 3)} of 3 rounds today</span></div>
      <p className="quiet small">Five questions a round, with no timer. A wrong answer shows the right one with its verse.</p>
      <div className="cards">
        {PRACTICE_GAMES.map((g) => (
          <Link key={g.id} to={`/practice/${g.id}`} className="card link practice-card">
            <h3>{g.name}</h3>
            <p className="small quiet" style={{ margin: 0 }}>{g.blurb}</p>
            {game.view.gamesPlayed.has(g.id) && <span className="tiny quiet">Played</span>}
          </Link>
        ))}
      </div>
      <p className="tiny quiet">The first three rounds each day earn 2 points for each right answer.</p>
    </section>
  );
}

