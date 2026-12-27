import { useMotionSettings } from '../lib/motion';
// The pieces of the game that appear on screen: the tree, the seals, the level bar, this week, and the cards.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { FAMILIES, SEAL, dayOf, fold, type GameContent, type GameView, type SealDef } from '@sb/shared';
import { useContent } from '../lib/library';
import { useMe } from '../lib/session';
import { allRecords, getRecord, whenSyncedOrOffline } from '../lib/sync';
import { clearGroup, leaveGroup, loadGroup, loadGroupSoon, useGroup } from '../lib/group';
import {
  backfill, dismissCard, gameContentOf, gamePrefsOf, onLogged, reconcile, resetGame, setServerLevels, useCards,
  type Card, type GameMode, type GamePrefs,
} from '../lib/game';
import { GROUND, buildSkeleton, renderTree, type Skeleton, type TreeColors } from '../lib/tree';

// ---------------------------------------------------------------- the live game

export interface Game {
  view: GameView;
  prefs: GamePrefs;
  /** Seals given, with the time each was given. */
  awards: Map<string, number>;
  /** Seals earned: what the log shows, and every award already given. Nothing is taken away. */
  earned: Set<string>;
  /** The game as this person sees it: 'off' when they or the server turned it off. */
  mode: GameMode;
  serverOn: boolean;
  /** Show points, levels, the tree and seals. */
  show: boolean;
  content?: GameContent;
  seed: string;
}

const GameContext = createContext<Game | null>(null);
export const useGame = () => useContext(GameContext);

function useNow(every: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

export function GameProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const content = useContent();
  const gc = useMemo(() => gameContentOf(content), [content]);
  const today = dayOf(useNow(60_000));
  const serverOn = me.server.levels !== false;
  setServerLevels(serverOn);
  const data = useLiveQuery(async () => {
    const [records, awards, prefs] = await Promise.all([allRecords('activity'), allRecords<{ at: number }>('awards'), getRecord<Partial<GamePrefs>>('prefs', 'game')]);
    return { records, awards, prefs };
  }, []);

  const value = useMemo<Game | null>(() => {
    if (!data) return null;
    const prefs = gamePrefsOf(data.prefs);
    const view = fold(data.records, { today, clearedAt: prefs.clearedAt, goal: prefs.goal, content: gc });
    const awards = new Map(data.awards.filter((a) => !prefs.clearedAt || a.data.at >= prefs.clearedAt).map((a) => [a.id, a.data.at]));
    const earned = new Set([...view.earned, ...[...awards.keys()].filter((id) => SEAL[id])]);
    const mode: GameMode = serverOn ? prefs.mode : 'off';
    return { view, prefs, awards, earned, mode, serverOn, show: mode !== 'off', content: gc, seed: me.user.id };
  }, [data, today, gc, serverOn, me.user.id]);

  // The one-time backfill waits for this device to hear from the server, so it never runs on an empty copy.
  useEffect(() => {
    let live = true;
    void whenSyncedOrOffline().then(() => {
      if (live) void backfill().catch(() => undefined);
    });
    return () => {
      live = false;
      resetGame();
      clearGroup();
    };
  }, [me.user.id]);
  // The group page: a joined device asks when the app opens, and again after it sends new reading.
  const groupOn = !!me.server.together;
  const joined = !!value?.prefs.joined;
  useEffect(() => {
    if (!groupOn || !joined) return;
    void loadGroup();
    return onLogged((e) => {
      if (e.ids.some((id) => id.startsWith('c:'))) loadGroupSoon();
    });
  }, [groupOn, joined]);
  // Turning the game Off also takes a person off the group page. The switch may have been made offline or on another
  // device, so any device that finds the game Off while still joined leaves, now or when it is next online.
  const turnedOff = value?.prefs.mode === 'off';
  const [online, setOnline] = useState(0);
  useEffect(() => {
    const on = () => setOnline((n) => n + 1);
    addEventListener('online', on);
    return () => removeEventListener('online', on);
  }, []);
  useEffect(() => {
    if (!groupOn || !joined || !turnedOff) return;
    void leaveGroup().catch(() => undefined);
  }, [groupOn, joined, turnedOff, online]);
  // Records that arrive from another device: give their seals quietly, and the daily goal if it is now met.
  useEffect(() => {
    if (!data || !gc) return;
    const t = setTimeout(() => void reconcile().catch(() => undefined), 1500);
    return () => clearTimeout(t);
  }, [data, gc]);

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

// ---------------------------------------------------------------- the tree

const TREE_COLORS: TreeColors = {
  ink: 'var(--tree-wood)',
  leaf: ['var(--tree-leaf-1)', 'var(--tree-leaf-2)', 'var(--tree-leaf-3)'],
  fruit: 'var(--tree-fruit)',
  water: 'var(--tree-water)',
  soil: 'var(--tree-soil)',
  seed: 'var(--tree-seed)',
};
const skeletons = new Map<string, Skeleton>();
function skeletonFor(seed: string) {
  let s = skeletons.get(seed);
  if (!s) {
    s = buildSkeleton(seed);
    skeletons.set(seed, s);
  }
  return s;
}

export function treeLabel(v: Pick<GameView, 'level' | 'stage' | 'into' | 'span' | 'books'>) {
  return `Level ${v.level}, ${v.stage.name}. ${v.into.toLocaleString()} of ${v.span.toLocaleString()} points to level ${v.level + 1}. ${v.books} ${v.books === 1 ? 'book' : 'books'} finished.`;
}

interface Layer { key: number; html: string; state: '' | 'entering' | 'leaving'; origin?: CSSProperties }
let layerKey = 1;

/** The tree, drawn for one person. When the level rises it grows from the foot of the trunk, in under a second. */
export function TreeView({ seed, level, progress, fruit, label, river = true, className = '' }: { seed: string; level: number; progress: number; fruit: number; label: string; river?: boolean; className?: string }) {
  const { reduce } = useMotionSettings('motion');
  const skel = useMemo(() => skeletonFor(seed), [seed]);
  const html = useMemo(() => renderTree(skel, { level, progress, fruit, colors: TREE_COLORS, river }), [skel, level, progress, fruit, river]);
  const [layers, setLayers] = useState<Layer[]>(() => [{ key: layerKey++, html, state: '' }]);
  const shownLevel = useRef(level);
  useEffect(() => {
    const top = layers[layers.length - 1];
    if (top && top.html === html) return;
    const grow = !reduce && level > shownLevel.current;
    shownLevel.current = level;
    if (!grow) {
      setLayers([{ key: layerKey++, html, state: '' }]);
      return;
    }
    const vb = html.match(/viewBox="([\d.\-]+) ([\d.\-]+) ([\d.\-]+)/);
    const origin = vb ? ({ '--ox': `${(((skel.bx - Number(vb[1])) / Number(vb[3])) * 100).toFixed(1)}%`, '--oy': `${(((GROUND - Number(vb[2])) / Number(vb[3])) * 100).toFixed(1)}%` } as CSSProperties) : undefined;
    setLayers((l) => [...l.filter((x) => x.state !== 'leaving').map((x) => ({ ...x, state: 'leaving' as const })), { key: layerKey++, html, state: 'entering', origin }]);
    const t = setTimeout(() => setLayers((l) => l.filter((x) => x.state !== 'leaving').map((x) => ({ ...x, state: '' as const }))), 900);
    return () => clearTimeout(t);
  }, [html]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`tree-box ${className}`} role="img" aria-label={label}>
      {layers.map((l) => (
        <div key={l.key} className={`tree-layer ${l.state ? `is-${l.state}` : ''}`} style={l.origin} dangerouslySetInnerHTML={{ __html: l.html }} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- level bar and numbers

export function LevelBar({ view, compact }: { view: GameView; compact?: boolean }) {
  const pct = Math.round(view.progress * 100);
  return (
    <div className={`level-meta ${compact ? 'compact' : ''}`}>
      <div className="level-line">
        <span className="level-num">Level {view.level}</span>
        <span className="stage-name">{view.stage.name}</span>
      </div>
      <div className="level-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Progress to level ${view.level + 1}`}>
        <i style={{ width: `${view.progress * 100}%` }} />
      </div>
      <p className="level-note">{view.into.toLocaleString()} of {view.span.toLocaleString()} points to level {view.level + 1}</p>
    </div>
  );
}

const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WDN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function WeekDots({ view }: { view: GameView }) {
  return (
    <ul className="week-days" aria-label="This week">
      {view.week.days.map((d, i) => (
        <li key={i} className={d === 'today' || (d === 'read' && i === todayIndex(view)) ? 'is-today' : ''}>
          <span className={`dot ${d === 'read' ? 'is-read' : d === 'missed' ? 'is-missed' : ''}`} role="img" aria-label={`${WDN[i]}: ${d === 'read' ? 'read' : d === 'missed' ? 'no reading' : d === 'today' ? 'today, not yet read' : 'still ahead'}`} />
          <span aria-hidden>{WD[i]}</span>
        </li>
      ))}
    </ul>
  );
}
function todayIndex(v: GameView) {
  for (let i = 0; i < 7; i++) {
    const start = v.week.start;
    const d = new Date(Date.UTC(Math.floor(start / 10000), (Math.floor(start / 100) % 100) - 1, (start % 100) + i));
    const n = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
    if (n === v.today) return i;
  }
  return -1;
}

export function weekNote(view: GameView) {
  const w = view.week;
  const i = todayIndex(view);
  const left = i < 0 ? 0 : 6 - i + (w.days[i] === 'read' ? 0 : 1);
  const need = 5 - w.count;
  if (w.count === 0 && i <= 2) return 'Read on five days out of seven and the week is kept.';
  if (w.kept) return `${w.count} of 7 days read. This week is kept.`;
  if (need <= left) return `${w.count} of 7 days read. ${need === 1 ? 'One more day keeps' : `${need} more days keep`} the week.`;
  return `${w.count} of 7 days read. A new week starts on Sunday.`;
}

// ---------------------------------------------------------------- seals

export function SealIcon({ seal, earned, fresh, size = 52 }: { seal: SealDef; earned: boolean; fresh?: boolean; size?: number }) {
  const mark = seal.hidden && !earned ? '?' : seal.mark;
  let ticks = '';
  for (let i = 0; i < seal.tier; i++) {
    const a = ((-90 + (i - (seal.tier - 1) / 2) * 16) * Math.PI) / 180;
    ticks += `M${(24 + Math.cos(a) * 19).toFixed(1)} ${(24 + Math.sin(a) * 19).toFixed(1)}L${(24 + Math.cos(a) * 21.4).toFixed(1)} ${(24 + Math.sin(a) * 21.4).toFixed(1)}`;
  }
  return (
    <span className={`seal ${earned ? 'is-earned' : ''} ${fresh ? 'is-new' : ''}`} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 48 48">
        <circle className="seal-disc" cx="24" cy="24" r="17.6" />
        <circle className="seal-ring" cx="24" cy="24" r="22.6" transform="rotate(-90 24 24)" />
        {ticks && <path className="seal-ticks" d={ticks} />}
      </svg>
      {/* Drawn by CSS, so the mark stays a picture and the button's name is the seal's name. */}
      <span className={`seal-mark ${mark.length >= 6 ? 'is-long' : mark.length === 5 ? 'is-mid' : ''}`} data-mark={mark} />
    </span>
  );
}

export const familyName = (id: string) => FAMILIES.find((f) => f.id === id)?.name ?? '';

// ---------------------------------------------------------------- the cards

/**
 * Cards wait their turn and show one at a time, after the chapter or session ends.
 * They never take focus from the text: screen readers hear them politely, and Tab, Escape or a tap reaches them.
 */
export function Celebrations() {
  const { duration } = useMotionSettings();
  const game = useGame();
  const cards = useCards();
  const card = cards.find((c) => c.ready);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissCard(card.id);
      if (e.key === 'Tab' && ref.current && !ref.current.contains(document.activeElement)) {
        e.preventDefault();
        ref.current.querySelector<HTMLElement>('button')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card]);
  if (!card || !game || game.mode !== 'on') return null;
  const more = cards.filter((c) => c.ready).length > 1;
  return (
    <div className="cel-overlay" onClick={(e) => e.target === e.currentTarget && dismissCard(card.id)}>
      <motion.div ref={ref} key={card.id} className="cel" role="status" aria-live="polite" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration(0.25) }}>
        {card.kind === 'level' ? <LevelCard card={card} seed={game.seed} /> : <SealsCard card={card} />}
        <button className="btn primary cel-go" onClick={() => dismissCard(card.id)}>{more ? 'Next' : 'Continue'}</button>
      </motion.div>
    </div>
  );
}

function LevelCard({ card, seed }: { card: Extract<Card, { kind: 'level' }>; seed: string }) {
  const { reduce } = useMotionSettings('motion');
  const [grown, setGrown] = useState(!!reduce);
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setGrown(true), 160);
    return () => clearTimeout(t);
  }, [reduce]);
  const level = grown ? card.to : card.from;
  return (
    <div className="cel-body">
      <p className="eyebrow">{card.stage ? 'A new stage' : 'Level up'}</p>
      <TreeView seed={seed} level={level} progress={grown ? card.progress : 1} fruit={card.books} label={`Your tree at level ${card.to}`} />
      <p className="cel-title">Level {card.to}</p>
      {card.to - card.from > 1 && <p className="tiny quiet">{card.to - card.from} levels at once.</p>}
      {card.stage && (
        <>
          <p className="cel-stage">{card.stage.name}</p>
          <p className="cel-verse">“{card.stage.verse}”</p>
          <p className="tiny quiet">{card.stage.ref}</p>
        </>
      )}
    </div>
  );
}

function SealsCard({ card }: { card: Extract<Card, { kind: 'seals' }> }) {
  const shown = card.seals.slice(0, 6);
  const more = card.seals.length - shown.length;
  return (
    <div className="cel-body">
      <p className="eyebrow">{card.seals.length === 1 ? 'A new seal' : `${card.seals.length} new seals`}</p>
      <div className="cel-list">
        {shown.map((id) => {
          const z = SEAL[id];
          if (!z) return null;
          return (
            <div key={id} className="cel-item">
              <SealIcon seal={z} earned fresh />
              <div>
                <b>{z.name}</b>
                <span>{familyName(z.fam)} · {z.how}</span>
              </div>
            </div>
          );
        })}
      </div>
      {more > 0 && <p className="tiny quiet">And {more} more. Every one is in My Study, Progress.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Home

/** Your tree, on Home under Continue reading: the tree, the level, the bar and this week. */
export function YourTreeCard() {
  const game = useGame();
  if (!game || !game.show) return null;
  const v = game.view;
  return (
    <details className="tree-card tree-compact">
      <summary>Your tree <span className="small quiet">Level {v.level} · {v.stage.name}</span></summary>
      <Link to="/me/progress" className="card link">
        <div className="tree-top">
          <TreeView seed={game.seed} level={v.level} progress={v.progress} fruit={v.books} label={treeLabel(v)} />
          <div className="stack tight grow"><LevelBar view={v} compact /><WeekDots view={v} /></div>
        </div>
        <GroupLine />
        <span className="small">View progress →</span>
      </Link>
    </details>
  );
}

/** For people who joined the group page, one line on the Home card with the group's bar. */
function GroupLine() {
  const game = useGame();
  const { group } = useGroup();
  if (!game?.prefs.joined || !group?.joined || !group.goal) return null;
  const g = group.goal;
  return (
    <div className="group-line">
      <span className="small"><b>{g.name}</b> · {g.total.toLocaleString()} of {g.target.toLocaleString()} chapters</span>
      <div className="level-bar" aria-hidden><i style={{ width: `${Math.min(1, g.total / g.target) * 100}%` }} /></div>
    </div>
  );
}
