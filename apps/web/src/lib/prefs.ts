// Reading preferences apply at once on this device and follow the person to their other devices.
import { useSyncExternalStore } from 'react';
import { hasUserDb } from './db';
import { putRecord } from './sync';

export interface Prefs {
  theme: 'parchment' | 'sepia' | 'night';
  textSize: number;
  font: 'literata' | 'atkinson' | 'garamond';
  layout: 'paragraph' | 'verse';
  redLetters: boolean;
  tools: 'simple' | 'full';
  hints: boolean;
  welcomed: boolean;
  seenHints: string[];
  panel: boolean;
  /** Which reference notes the study panel shows: 'kjv1611' (the translators' margin notes) or a source id from notes.json ('scofield', 'gill', 'genekim', ...). */
  notesSource: string;
  /** Note sets hidden by default (they question the KJV) that this person has turned on in Settings. */
  shownNoteSets: string[];
  /** Which Bible the reader shows: 'kjv' (the default) or another edition id (editions.ts). Everything else uses the KJV. */
  edition: string;
  /** A second Bible shown beside the first, verse by verse, or '' for none. Any two editions can be compared. */
  compare: string;
  /** Read aloud with a person's voice (LibriVox recordings) or the device's own voice. */
  voice: 'human' | 'device';
  /** How fast the device's voice reads: 0.85 slower, 1 normal, 1.15 faster. Recordings have their own speed button. */
  speechRate: number;
  /** The reader's tools stay at the top of the text: 'auto' tucks them away while you read, 'pinned' keeps them showing. */
  readerBar: 'auto' | 'pinned';
  /** Whether the AI chat may use this person's notes, highlights and study answers. null until they choose. */
  aiNotes: boolean | null;
  /** Whether the AI chat is told which chapter, study or answer is open. */
  aiPage: boolean;
}

const DEFAULTS: Prefs = {
  theme: typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'parchment',
  textSize: 19,
  font: 'literata',
  layout: 'paragraph',
  redLetters: true,
  tools: 'simple',
  hints: true,
  welcomed: false,
  seenHints: [],
  panel: true,
  notesSource: 'kjv1611',
  shownNoteSets: [],
  edition: 'kjv',
  compare: '',
  voice: 'human',
  speechRate: 0.95,
  readerBar: 'auto',
  aiNotes: null,
  aiPage: true,
};

let owner = '';
let prefs: Prefs = { ...DEFAULTS };

/** Migrate the old device preference only for the account that last used this device. */
export function switchPreferences(id = '') {
  const legacy = id && safeParse(localStorage.getItem('sb-me'))?.user?.id === id
    ? localStorage.getItem('sb-prefs') : null;
  owner = id;
  const key = `sb-prefs-${id}`;
  prefs = { ...DEFAULTS, ...(id ? safeParse(localStorage.getItem(key) ?? legacy) : {}) };
  if (legacy) localStorage.setItem(key, JSON.stringify(prefs));
  localStorage.removeItem('sb-prefs');
  localStorage.removeItem('sb-studies');
  applyPrefs();
  subs.forEach(f => f());
}
const subs = new Set<() => void>();

function safeParse(s: string | null) {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
}

export function applyPrefs(p: Prefs = prefs) {
  const root = document.documentElement;
  root.dataset.theme = p.theme;
  if (p.font === 'literata') delete root.dataset.font;
  else root.dataset.font = p.font;
  root.style.setProperty('--text-size', `${p.textSize}px`);
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', p.theme === 'night' ? '#12151B' : p.theme === 'sepia' ? '#F0E6CF' : '#FAF6EE');
}

export function getPrefs() {
  return prefs;
}

export function setPrefs(patch: Partial<Prefs>, opts: { sync?: boolean } = {}) {
  prefs = { ...prefs, ...patch };
  if (owner) localStorage.setItem(`sb-prefs-${owner}`, JSON.stringify(prefs));
  applyPrefs();
  subs.forEach((f) => f());
  if (owner && opts.sync !== false && hasUserDb()) void putRecord('prefs', 'reading', prefs as unknown as Record<string, unknown>);
}

/** Preferences saved on another device arrive here. */
export function adoptPrefs(remote: Partial<Prefs> | undefined) {
  if (!remote) return;
  setPrefs(remote, { sync: false });
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => prefs,
  );
}

export function markHint(id: string) {
  if (!prefs.seenHints.includes(id)) setPrefs({ seenHints: [...prefs.seenHints, id] });
}
