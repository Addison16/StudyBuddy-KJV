import type { StudyCoverSpec } from './studyCovers';

// ---------- Bible pack ----------

/** A token is plain text, or [text, strongs, flags]. Flags: 1 = supplied word (italic), 2 = words of Christ, 4 = divine name. */
export type Token = string | [string, string, number];

export interface Verse {
  t: Token[];
  /** A paragraph starts at this verse. */
  p?: 1;
  /** Translators' margin notes: [token index after which the mark sits, note text]. */
  f?: [number, string][];
  /** A heading printed before this verse (Psalm 119 letters, or a translation's section headings). */
  h?: string;
  /** Another translation's own number for this verse, where it numbers it differently from the KJV ("50:3"). */
  o?: string;
  /** Shown in place of the words where a translation has no verse here ("The BSB leaves this verse out."). */
  x?: string;
}

export interface Chapter {
  /** Psalm title. */
  d?: Token[];
  /** Translators' margin notes on the psalm title, placed like Verse.f. */
  df?: [number, string][];
  v: Verse[];
  /** A closing note printed after the last verse (the subscriptions of Paul's letters). */
  post?: Token[];
  /** The chapter's contents line, as the 1611 printed it above the chapter. */
  s?: string;
  /** A line about the chapter's verse numbers, where a translation numbers them differently from the KJV. */
  n?: string;
}

export interface BiblePack {
  format: 1;
  source: string;
  /** Which Bible this is (see editions.ts). Missing on the default KJV pack built before editions existed. */
  edition?: string;
  /** Book id → chapters. */
  text: Record<string, Chapter[]>;
}

export const FLAG_ADD = 1;
export const FLAG_WJ = 2;
export const FLAG_ND = 4;

export function tokenText(t: Token): string {
  return typeof t === 'string' ? t : t[0];
}

export function verseText(v: Verse): string {
  return v.t.map(tokenText).join('').replace(/\s+/g, ' ').trim();
}

// ---------- Reference notes (Scofield, the Treasury, Gill, Matthew Henry) ----------

/** A run of note text: plain, [1, italic], [2, bold], or [3, a Bible reference, start verse id, end verse id]. */
export type NoteRun = string | [1, string] | [2, string] | [3, string, number, number];
/** A note is a list of paragraphs. */
export type NoteBody = NoteRun[][];
/** One note. s and e are verse ids (s = e for one verse). Verse 0 is a chapter introduction; chapter 0 a book introduction. */
export interface NoteEntry {
  s: number;
  e: number;
  b: NoteBody;
  /** Where this one note comes from, for sources made of separate articles or videos (Gene Kim, Kent Hovind). */
  a?: NoteOrigin;
}
/** The article or video one note was taken from or points to. */
export interface NoteOrigin {
  /** Title of the article, sermon or video. */
  t: string;
  /** Link to the original. */
  u: string;
  /** Link to the video of the same teaching, when there is one. */
  v?: string;
  /** Date first published (YYYY-MM-DD). */
  d?: string;
  /** Who wrote it up, when that is someone other than the teacher. */
  w?: string;
  /** The passage the original covers, as the original names it ("Revelation 12:7-10"). */
  p?: string;
  /** A Study Buddy guide to a source, with its page or playback time. The body is editorial. */
  guide?: { kind: 'article' | 'video'; at: string };
}
/** One book of one notes source, as downloaded. */
export interface NotesBook {
  format: 1;
  source: string;
  book: string;
  entries: NoteEntry[];
}
/** A notes source as the server lists it. */
export interface NotesSource {
  id: string;
  name: string;
  short: string;
  description: string;
  credit: string;
  license: string;
  /** Who said it: the author or teacher, as a reader would name them ("John Gill", "Dr. Gene Kim"). */
  author: string;
  /** The work, with its date ("Exposition of the Entire Bible, 1746-1766"). */
  work: string;
  /** What kind of source this is, for grouping in the picker. */
  kind: 'commentary' | 'cross-references' | 'teaching' | 'links' | 'books';
  /** Where the copy in the app came from: a name and a link a reader can follow. */
  origin: { name: string; url: string };
  /** A link to the licence or the permission, when there is one to read. */
  licenseUrl?: string;
  /** Set when the source covers only part of the Bible ("Psalms only"). */
  coverage?: string;
  /** Hidden from the notes pickers until a person turns it on in Settings (sets that question the KJV text). */
  optIn?: boolean;
  /** Study Buddy's own warning, shown with the set, where it parts from the King James Bible or from six-day creation. */
  caution?: string;
  /** Study Buddy's own warnings on particular notes, by verse id range (vid). Shown above that note; the note itself is unchanged. */
  verseCautions?: { s: number; e: number; text: string }[];
  /** True when the source's own text is not in the app, only links to where it is (Kent Hovind's videos). */
  linksOnly?: boolean;
  /** What the link under a links-only note says before the site's name ("Watch on" when not given). */
  linkLabel?: string;
  /** Browse a small, selective source without opening all 66 book downloads. */
  readingIndex?: { title: string; kind: 'article' | 'video'; ranges: [number, number][] }[];
  /** Whole documents shipped with the source, unedited (Dr. Hovind's seminar notebook), at /api/v1/notes/:source/files/:name. */
  documents?: NotesDocument[];
  /** Book id -> size of that book's download. */
  books: Record<string, { bytes: number; sha256: string; entries: number }>;
  bytes: number;
}

/** A whole document that comes with a notes source, served as it is. */
export interface NotesDocument {
  name: string;
  title: string;
  type: string;
  bytes: number;
  sha256: string;
  credit: string;
  license: string;
  origin: { name: string; url: string };
}

// ---------- Bible dictionaries and topical indexes (Easton, Smith, Nave, Torrey) ----------

/** A run of article text: a note run, or [4, text, headword], a "see" link to another article of the same work. */
export type DictRun = NoteRun | [4, string, string];
export type DictBody = DictRun[][];
/** One article. Two articles can share a headword (Easton has two called Kadesh); they are shown together. */
export interface DictArticle {
  /** The headword as the work prints it, used as the article's key ("AARON"). */
  k: string;
  /** The headword for reading ("Aaron"). */
  h: string;
  b: DictBody;
}
/** A whole work, as stored on the server. */
export interface DictBook {
  format: 1;
  source: string;
  articles: DictArticle[];
}
/** A dictionary or topical index as the server lists it. */
export interface DictSource {
  id: string;
  name: string;
  short: string;
  description: string;
  author: string;
  work: string;
  kind: 'dictionary' | 'topical';
  credit: string;
  license: string;
  origin: { name: string; url: string };
  articles: number;
}
/** One place a verse is cited in a dictionary or topical index. */
export interface DictCitation {
  source: string;
  /** The article's key and its readable headword. */
  k: string;
  h: string;
  /** For a topical index, the line of the topic that cites the verse ("Is a fruit of the Spirit"). */
  line?: string;
}

export interface StrongsEntry {
  /** lemma in the original script */
  l: string;
  /** transliteration */
  x?: string;
  /** pronunciation */
  p?: string;
  /** derivation */
  r?: string;
  /** Strong's definition */
  d?: string;
  /** how the KJV translates it */
  k?: string;
}

// ---------- Depth ----------

export const DEPTHS = [
  { n: 1, name: 'Ankle deep', suits: 'New to the Bible. Nothing is assumed.', minutes: '10 to 15 minutes', shelf: 'first-steps' },
  { n: 2, name: 'Knee deep', suits: 'Knows the gospel and the main Bible story', minutes: '15 to 25 minutes', shelf: 'growing' },
  { n: 3, name: 'Waist deep', suits: 'Reads the Bible regularly', minutes: '25 to 40 minutes', shelf: 'deep-waters' },
  { n: 4, name: 'Waters to swim in', suits: 'Ready for hard passages and long arguments', minutes: '40 to 60 minutes', shelf: 'deep-waters' },
] as const;

export const SHELVES = [
  { id: 'first-steps', name: 'First Steps', blurb: 'For the first weeks of faith. Short sessions, nothing assumed.' },
  { id: 'growing', name: 'Growing', blurb: 'Doctrine, the words of Jesus, the Spirit and the start of the story.' },
  { id: 'deep-waters', name: 'Deep Waters', blurb: 'Long arguments and the whole Bible open at once.' },
] as const;

export function shelfForDepth(depth: number): string {
  return depth <= 1 ? 'first-steps' : depth === 2 ? 'growing' : 'deep-waters';
}

/** Suggest a depth from session length and the tools a study uses. The author has the final say. */
export function suggestDepth(minutesPerSession: number, blockTypes: string[]): number {
  let d = minutesPerSession <= 15 ? 1 : minutesPerSession <= 25 ? 2 : minutesPerSession <= 40 ? 3 : 4;
  const checks = blockTypes.filter((t) => t === 'reflect').length;
  if (d < 4 && checks > 6) d += 1;
  return d;
}

// ---------- Studies ----------

export type Block =
  | { type: 'read'; ref: string; focus?: string }
  | { type: 'teach'; text: string; compare?: { study: string; session: number }; media?: { fileId: string; name: string; kind: 'image' | 'pdf' }[] }
  | { type: 'reflect'; prompt: string }
  | { type: 'check'; prompt: string; options: string[]; answer: number; explain?: string }
  | { type: 'memorize'; ref: string }
  | { type: 'pray'; prompt: string }
  | { type: 'act'; prompt: string }
  | { type: 'followup'; prompt: string };

export type BlockType = Block['type'];

export const BLOCK_INFO: Record<BlockType, { label: string; hint: string }> = {
  read: { label: 'Read', hint: 'A passage shown from the KJV with every reader tool' },
  teach: { label: 'Teach', hint: 'Short teaching in plain words' },
  reflect: { label: 'Reflect', hint: 'An open question with room to write' },
  check: { label: 'Check', hint: 'A quick question with choices, explained after answering' },
  memorize: { label: 'Memorize', hint: 'A verse to learn, added to the memory list in one tap' },
  pray: { label: 'Pray', hint: 'A short prompt for prayer' },
  act: { label: 'Act', hint: 'One concrete step to take before the next session' },
  followup: { label: 'Follow up', hint: 'A place to park a question for later' },
};

export interface Session {
  title: string;
  minutes?: number;
  blocks: Block[];
}

// A study file can refer to a known book, but cannot supply a store URL.
export const STUDY_BOOK_KEYS = ['ruckman-errors'] as const;

export interface StudyDoc {
  sourceBook?: (typeof STUDY_BOOK_KEYS)[number];
  cover?: StudyCoverSpec;
  format: 1;
  id?: string;
  title: string;
  promise: string;
  summary?: string;
  depth: number;
  tags?: string[];
  learn?: string[];
  before?: string[];
  minutes?: number;
  sessions: Session[];
  author?: { name: string; id?: string };
  credit?: string;
  review?: { status: 'draft' | 'reviewed'; by?: string; at?: string };
}

export interface StudySummary {
  cover?: StudyCoverSpec;
  id: string;
  title: string;
  promise: string;
  depth: number;
  shelf: string;
  sessions: number;
  minutes: number;
  tags: string[];
  origin: 'builtin' | 'user';
  author: string;
  ownerId?: string;
  visibility: 'private' | 'public';
  status: 'draft' | 'published';
  review: 'draft' | 'reviewed';
  version: number;
  updatedAt?: string;
  order?: number;
  refs?: string[];
  /** Why an admin took it down. Only its author and admins see this. */
  takedown?: Takedown | null;
}

export interface Takedown {
  reason: string;
  by: string;
  at: number;
}

export interface TemplateDoc {
  id: string;
  name: string;
  bestFor: string;
  shape: string;
  depth: number;
  minutes: number;
  session: Session;
}

// ---------- Answers ----------

export const ANSWER_SOURCE_LABELS = ['Established', 'Majority view', 'Debated', 'Teaching', 'Commentary'] as const;

export interface AnswerDoc {
  id: string;
  number?: number;
  group: string;
  question: string;
  sentence: string;
  bible: { ref: string; note: string }[];
  thinking: string[];
  evidence: { label: typeof ANSWER_SOURCE_LABELS[number]; claim: string; source: string; url?: string }[];
  pushbacks: { objection: string; reply: string }[];
  differ?: string;
  say: string;
  deeper: { study?: string; session?: number; read?: string[]; further?: string[] };
  status: 'draft' | 'reviewed';
  reviewedBy?: string;
  reviewedAt?: string;
  origin?: 'builtin' | 'user';
  author?: string;
  authorId?: string | null;
  /** False when an admin took it down. Only its author and admins see it then. */
  live?: boolean;
  takedown?: Takedown | null;
}

// ---------- Personal data that syncs ----------

export const COLLECTIONS = [
  'highlights',
  'notes',
  'bookmarks',
  'followups',
  'progress',
  'responses',
  'reading',
  'plans',
  'memory',
  'practice',
  'prefs',
  // The prayer list: private to its owner unless they share one with the group page.
  'prayers',
  // The reading log and the seals given from it. Records here are written once and never edited.
  'activity',
  'awards',
] as const;
export type Collection = (typeof COLLECTIONS)[number];

/** Collections where two edits are both kept instead of the later one winning. */
export const KEEP_BOTH: Collection[] = ['notes', 'responses'];

export interface SyncChange {
  collection: Collection;
  id: string;
  data: Record<string, unknown> | null;
  deleted?: boolean;
  baseVersion: number;
  updatedAt: number;
  changeId: string;
}

export interface SyncRecord {
  collection: Collection;
  id: string;
  data: Record<string, unknown> | null;
  deleted: boolean;
  version: number;
  updatedAt: number;
  seq: number;
}

export const HIGHLIGHT_COLORS = ['sun', 'leaf', 'sky', 'rose', 'plum', 'clay'] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];

// ---------- AI ----------

export const AI_PROVIDER_KINDS = {
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', api: 'openai', needsKey: true, note: 'Paste a key from OpenRouter. Requests use your OpenRouter account.' },
  anthropic: { label: 'Anthropic (Claude)', baseUrl: 'https://api.anthropic.com', api: 'anthropic', needsKey: true, note: 'Paste an API key from console.anthropic.com. Billed by Anthropic by use.' },
  openai: { label: 'OpenAI (GPT)', baseUrl: 'https://api.openai.com/v1', api: 'openai', needsKey: true, note: 'Paste an API key from platform.openai.com. Billed by OpenAI by use.' },
  google: { label: 'Google (Gemini)', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', api: 'openai', needsKey: true, note: 'Keys come from Google AI Studio.' },
  xai: { label: 'xAI (Grok)', baseUrl: 'https://api.x.ai/v1', api: 'openai', needsKey: true, note: 'Paste an API key from console.x.ai. This uses the xAI API account.' },
  mistral: { label: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', api: 'openai', needsKey: true, note: 'Paste an API key from console.mistral.ai.' },
  deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', api: 'openai', needsKey: true, note: 'Paste an API key from platform.deepseek.com.' },
  ollama: { label: 'Ollama (local)', baseUrl: 'http://localhost:11434/v1', api: 'openai', needsKey: false, note: 'Enter the address of the machine running Ollama. Nothing leaves your network.' },
  lmstudio: { label: 'LM Studio (local)', baseUrl: 'http://localhost:1234/v1', api: 'openai', needsKey: false, note: 'Enter the address of the machine running LM Studio.' },
  custom: { label: 'Other OpenAI-compatible service', baseUrl: '', api: 'openai', needsKey: false, note: 'Any service that speaks the OpenAI format works.' },
} as const;
export type AiProviderKind = keyof typeof AI_PROVIDER_KINDS;
