// The foot of a chapter in the reader. It decides when a chapter counts as read, and shows one line when it does.
// A chapter counts when its end came into view and it was on screen long enough: one second for every ten words.
// Listening counts when the voice reaches the end. Nothing here interrupts the text, and cards wait until the chapter is left.
import { useEffect, useRef, useState } from 'react';
import { activityId, chapterName, chapterWords, dayOf, readingFloor, type Book, type Chapter } from '@sb/shared';
import { chapterAct, holdCards, logActs, onLogged, setGamePrefs, type GameEvent } from '../lib/game';
import { LevelBar, useGame } from './Game';
import { useMe } from '../lib/session';

export function ChapterEnd({ book, ch, chapter }: { book: Book; ch: number; chapter: Chapter }) {
  const game = useGame();
  const end = useRef<HTMLDivElement>(null);
  const [event, setEvent] = useState<GameEvent | null>(null);
  const [reached, setReached] = useState(false);
  const [counted, setCounted] = useState<'before' | 'now' | null>(null);
  const [ask, setAsk] = useState(false);

  // Cards wait while this chapter is open.
  useEffect(() => holdCards(), [book.id, ch]);

  // Hear about this chapter being logged, by reading here or by the read-aloud voice.
  useEffect(() => {
    setEvent(null);
    setReached(false);
    setCounted(null);
    setAsk(false);
    return onLogged((e) => {
      if (e.ids.some((id) => id === activityId.chapter(dayOf(Date.now()), book.id, ch))) {
        setEvent(e);
        setCounted('now');
      }
    });
  }, [book.id, ch]);

  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const words = chapterWords(chapter);
    const floor = readingFloor(words);
    let shownMs = 0;
    let since = document.visibilityState === 'visible' ? Date.now() : 0;
    let seenEnd = false;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const secs = () => (shownMs + (since ? Date.now() - since : 0)) / 1000;
    const tryCount = () => {
      clearTimeout(timer);
      if (done || !seenEnd || !since) return;
      const s = secs();
      if (s < floor) {
        timer = setTimeout(tryCount, (floor - s) * 1000 + 50);
        return;
      }
      done = true;
      void logActs([chapterAct(book.id, ch, 'read', { secs: Math.ceil(s), words })]).then((e) => {
        if (!e) setCounted((c) => c ?? 'before');
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (!since) since = Date.now();
        tryCount();
      } else if (since) {
        shownMs += Date.now() - since;
        since = 0;
        clearTimeout(timer);
      }
    };
    const io = new IntersectionObserver((entries) => {
      if (entries.some((x) => x.isIntersecting) && !seenEnd) {
        seenEnd = true;
        setReached(true);
        tryCount();
      }
    });
    io.observe(el);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      io.disconnect();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [book.id, ch, chapter]);

  // The first chapter since the game began brings the one question. It stays on screen once answered.
  const unasked = !!game && game.mode === 'on' && !game.prefs.asked;
  useEffect(() => {
    if (counted === 'now' && unasked) setAsk(true);
  }, [counted, unasked]);

  const on = game?.mode === 'on';
  const name = chapterName(book.id, ch);
  return (
    <div ref={end} className="chapter-end">
      {on && event && counted === 'now' && (
        <div className="read-line" role="status">
          <p>
            <b>{name} read.</b> {event.gained.toLocaleString()} points.
            {event.goalMet && <> Daily goal met. 10 points.</>}
          </p>
          <LevelBar view={event.after} compact />
        </div>
      )}
      {on && reached && counted === 'before' && (
        <p className="read-line is-quiet" role="status">{name} was counted earlier today. A chapter counts once a day.</p>
      )}
      {ask && <FirstQuestion />}
    </div>
  );
}

/** After the first chapter, the app asks once whether to keep track. */
function FirstQuestion() {
  const game = useGame();
  const me = useMe();
  const inGroup = !!(game?.prefs.joined && me.server.together);
  const [answered, setAnswered] = useState<string | null>(null);
  const pick = (mode: 'on' | 'quiet' | 'off', said: string) => {
    void setGamePrefs({ mode, asked: true });
    setAnswered(said);
  };
  if (answered) return <p className="read-line is-quiet" role="status">{answered}</p>;
  return (
    <div className="card first-question">
      <p className="cel-title" style={{ fontSize: 'var(--fs-l, 1.15rem)', margin: 0 }}>Keep track of your reading?</p>
      <p className="small quiet" style={{ margin: '4px 0 12px' }}>
        Levels grow a tree as you read, and achievements mark the books, landmarks and habits along the way. Quietly keeps the tree and Progress tab without lines or cards.
      </p>
      <div className="row wrap">
        <button className="btn primary small" onClick={() => pick('on', 'Levels and achievements are on. Your tree is on Home.')}>Yes</button>
        <button className="btn small" onClick={() => pick('quiet', 'Kept quietly. Your tree is on Home and in My Study, Progress.')}>Quietly</button>
        <button className="btn small ghost" onClick={() => pick('off', 'No levels or achievements. Chapters are still marked read. You can change this in Settings.')}>No thanks</button>
      </div>
      {inGroup && <p className="tiny quiet" style={{ margin: '10px 0 0' }}>No thanks also takes you off the group page. What you added stays in the bar without your name.</p>}
    </div>
  );
}
