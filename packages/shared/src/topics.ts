import type { Passage } from './refs';
import { chapterCount, formatPassage, parseRef, verseCount, vid } from './refs';
import { BOOKS, bookByNumber, findBook, normBookName } from './books';

/**
 * Words people search for that the KJV does not use, or uses in another sense, with passages that speak to them.
 * The verses shown always come from the KJV in the app. pnpm test checks every reference.
 */
export interface Topic { title: string; words: string[]; refs: string[]; care?: string }

export const TOPICS: Topic[] = [
  { title: 'Anxiety and worry', words: ['anxiety', 'anxious', 'worry', 'worries', 'worried', 'worrying', 'stress', 'stressed', 'overwhelmed', 'panic', 'nervous'], refs: ['Philippians 4:6-7', '1 Peter 5:7', 'Matthew 6:31-34', 'Psalm 94:19', 'Isaiah 41:10'] },
  { title: 'Depression and despair', words: ['depression', 'depressed', 'hopeless', 'hopelessness', 'sadness', 'despair'], refs: ['Psalm 42:11', 'Psalm 34:17-18', 'Matthew 11:28-30', 'Lamentations 3:22-23', 'Romans 15:13'] },
  { title: 'When life feels too heavy', words: ['suicide', 'suicidal', 'self harm', 'self-harm', 'kill myself', 'killing myself', 'want to die', 'end my life'], refs: ['Psalm 34:18', 'Psalm 40:1-2', 'Matthew 11:28', 'Romans 8:38-39', 'Psalm 139:13-14'],
    care: 'If you are thinking about hurting yourself, please talk to someone right now. In the US, call or text 988 at any hour. Anywhere else, call your local emergency number.' },
  { title: 'Loneliness', words: ['loneliness', 'lonely', 'alone'], refs: ['Deuteronomy 31:8', 'Hebrews 13:5', 'Matthew 28:20', 'Psalm 68:5-6'] },
  { title: 'Grief and loss', words: ['grief', 'grieving', 'bereavement', 'funeral', 'loss'], refs: ['John 11:25-26', '1 Thessalonians 4:13-14', 'Psalm 23:4', 'Matthew 5:4', 'Revelation 21:4'] },
  { title: 'Addiction', words: ['addiction', 'addicted', 'addict', 'alcohol', 'alcoholism', 'alcoholic', 'drugs', 'drug'], refs: ['1 Corinthians 10:13', 'John 8:36', 'Ephesians 5:18', 'Proverbs 20:1', 'Romans 6:14'] },
  { title: 'Lust and purity', words: ['pornography', 'porn', 'purity', 'sex', 'premarital sex'], refs: ['Matthew 5:28', '1 Corinthians 6:18-20', 'Job 31:1', '1 Thessalonians 4:3-5', '1 Corinthians 10:13'] },
  { title: 'Dating', words: ['dating', 'boyfriend', 'girlfriend', 'relationship', 'relationships'], refs: ['2 Corinthians 6:14', 'Proverbs 4:23', '1 Corinthians 13:4-7', '1 Thessalonians 4:3-5'] },
  { title: 'Marriage', words: ['marriage', 'wedding'], refs: ['Genesis 2:24', 'Ephesians 5:25', 'Ephesians 5:33', 'Hebrews 13:4', 'Proverbs 18:22'] },
  { title: 'Divorce', words: ['divorce', 'divorced'], refs: ['Matthew 19:4-6', 'Matthew 19:9', 'Malachi 2:16', '1 Corinthians 7:10-11'] },
  { title: 'Homosexuality', words: ['homosexuality', 'homosexual', 'gay', 'lesbian', 'lgbt', 'lgbtq', 'same-sex marriage', 'gay marriage'], refs: ['Genesis 2:24', 'Romans 1:26-27', '1 Corinthians 6:9-11'] },
  { title: 'Life before birth', words: ['abortion', 'unborn', 'pregnancy', 'pregnant'], refs: ['Psalm 139:13-16', 'Jeremiah 1:5', 'Exodus 20:13'] },
  { title: 'Racism', words: ['racism', 'racist', 'prejudice'], refs: ['Acts 17:26', 'Galatians 3:28', 'James 2:8-9', 'Revelation 7:9'] },
  { title: 'Money and debt', words: ['money', 'debt', 'finances', 'financial', 'budget', 'bills'], refs: ['Matthew 6:24', '1 Timothy 6:10', 'Proverbs 22:7', 'Hebrews 13:5', 'Philippians 4:19'] },
  { title: 'Work', words: ['career', 'workplace', 'unemployed', 'unemployment', 'laziness', 'lazy'], refs: ['Colossians 3:23', 'Proverbs 16:3', '2 Thessalonians 3:10', 'Proverbs 13:4'] },
  { title: 'Anger', words: ['anger', 'angry', 'temper'], refs: ['James 1:19-20', 'Ephesians 4:26-27', 'Proverbs 15:1', 'Proverbs 16:32'] },
  { title: 'Forgiveness', words: ['forgiveness', 'forgive', 'forgiving', 'grudge', 'resentment'], refs: ['Ephesians 4:32', '1 John 1:9', 'Matthew 6:14-15', 'Colossians 3:13'] },
  { title: 'Bullying and enemies', words: ['bullying', 'bully', 'bullied', 'haters', 'revenge'], refs: ['Matthew 5:44', 'Romans 12:19-21', 'Psalm 27:1', '1 Peter 3:9'] },
  { title: 'Parents and children', words: ['parenting', 'parents', 'kids', 'raising children', 'teenagers'], refs: ['Proverbs 22:6', 'Ephesians 6:1-4', 'Deuteronomy 6:6-7', 'Psalm 127:3'] },
  { title: 'Your worth to God', words: ['self-esteem', 'self esteem', 'self-worth', 'self worth', 'insecurity', 'insecure', 'worthless', 'identity'], refs: ['Psalm 139:14', 'Genesis 1:27', 'Ephesians 2:10', '1 Samuel 16:7', 'Luke 12:6-7'] },
  { title: 'Sickness and healing', words: ['cancer', 'illness', 'sick', 'healing', 'pain', 'chronic pain'], refs: ['James 5:14-15', 'Psalm 103:2-3', '2 Corinthians 12:9', 'Revelation 21:4'] },
  { title: 'The Trinity', words: ['trinity', 'triune', 'godhead'], refs: ['1 John 5:7', 'Matthew 28:19', 'John 1:1', '2 Corinthians 13:14'] },
  { title: 'The rapture', words: ['rapture', 'end times', 'second coming'], refs: ['1 Thessalonians 4:16-17', '1 Corinthians 15:51-52', 'John 14:2-3', 'Matthew 24:36'] },
  { title: 'Creation and evolution', words: ['evolution', 'big bang', 'science', 'age of the earth'], refs: ['Genesis 1:1', 'Genesis 1:31', 'Exodus 20:11', 'Psalm 33:6-9', 'Romans 1:20'] },
  { title: 'Dinosaurs', words: ['dinosaur', 'dinosaurs'], refs: ['Genesis 1:24-25', 'Job 40:15-18', 'Exodus 20:11'] },
  { title: 'How to be saved', words: ['salvation', 'saved', 'be saved', 'get saved', 'how to be saved', 'getting saved', 'go to heaven'], refs: ['Romans 3:23', 'Romans 6:23', 'John 3:16', 'Romans 10:9-10', 'Ephesians 2:8-9'] },
  { title: 'Gossip', words: ['gossip', 'gossiping', 'swearing', 'cussing', 'cursing'], refs: ['Ephesians 4:29', 'Proverbs 16:28', 'Proverbs 11:13', 'James 3:10'] },
  { title: 'Guilt and shame', words: ['guilt', 'guilty', 'shame', 'ashamed', 'regret'], refs: ['Romans 8:1', '1 John 1:9', 'Psalm 103:12', 'Isaiah 1:18'] },
  { title: 'Doubt', words: ['doubt', 'doubts', 'doubting'], refs: ['Mark 9:24', 'James 1:5-6', 'John 20:27-29', 'Jude 1:22'] },
  { title: 'Weary and discouraged', words: ['motivation', 'discouraged', 'discouragement', 'burnout', 'tired', 'exhausted', 'giving up', 'encouragement'], refs: ['Isaiah 40:31', 'Galatians 6:9', 'Joshua 1:9', 'Matthew 11:28'] },
  { title: 'Sleep', words: ['insomnia', 'sleepless', 'nightmares', 'sleep'], refs: ['Psalm 4:8', 'Proverbs 3:24', 'Psalm 127:2'] },
  { title: 'Tattoos', words: ['tattoo', 'tattoos'], refs: ['Leviticus 19:28', '1 Corinthians 6:19-20', '1 Samuel 16:7'] },
];

const byWord = new Map(TOPICS.flatMap((t) => t.words.map((w) => [w, t] as const)));
const FILLER = /\b(?:bible|verses?|scriptures?|passages?|kjv|about|on|for|with|what|does|do|the|say|says|is|are|a|an|my|i'm|im|i|am|feel|feeling|dealing|help|me|god|to)\b/g;

/** The topic a search is asking about, or undefined. "Bible verses about anxiety" and "anxiety" are the same question. */
export function topicFor(query: string): Topic | undefined {
  const q = query.toLowerCase().replace(/’/g, "'").replace(/[^a-z' -]/g, ' ').replace(/\s+/g, ' ').trim();
  // Someone in danger may write a whole sentence, so these words count anywhere in it.
  const urgent = TOPICS.find((t) => t.care && t.words.some((w) => ` ${q} `.includes(` ${w} `)));
  return urgent ?? byWord.get(q) ?? byWord.get(q.replace(FILLER, ' ').replace(/\s+/g, ' ').trim());
}

/** Single-letter edits between two words, counting two swapped neighbours as one. Stops caring past max. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [], prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    before = prev;
    prev = row;
  }
  return prev[b.length];
}

const allowed = (word: string) => (word.length < 5 ? 1 : 2);

/** References that a mistyped one probably meant: "Jhon 3:16", "Corinthians 13" or a verse past a chapter's end. */
export function suggestRefs(input: string): string[] {
  const m = input.trim().replace(/\s+/g, ' ').match(/^((?:[1-3]\s*)?[A-Za-z][A-Za-z .]*?)\s*(\d.*)$/);
  if (!m || parseRef(input)) return [];
  const [, name, numbers] = m;
  const out: Passage[] = [];
  const known = findBook(name);
  if (known) {
    // The book is right but the place is not: offer the chapter, or the book's last one.
    const ch = Number(numbers.match(/^\d+/)![0]);
    const c = ch >= 1 && ch <= chapterCount(known.n) ? ch : chapterCount(known.n);
    out.push({ start: vid(known.n, c, 1), end: vid(known.n, c, verseCount(known.n, c)) });
  } else {
    const want = normBookName(name);
    const near = BOOKS.flatMap((b) => {
      const full = normBookName(b.name);
      // A numbered book typed without its number: every book of that name fits.
      const forms = [full, ...(/^\d/.test(full) && !/^\d/.test(want) ? [full.slice(1)] : [])];
      const d = Math.min(...forms.map((f) => editDistance(want, f, allowed(want))));
      return d <= allowed(want) ? [{ b, d }] : [];
    }).sort((x, y) => x.d - y.d || x.b.n - y.b.n).filter((x, _, all) => x.d === all[0].d);
    // "Jhon" is John before it is 1 John.
    const plain = near.filter(({ b }) => !/^\d/.test(b.name));
    for (const { b } of plain.length ? plain : near) {
      const p = parseRef(`${bookByNumber(b.n)!.name} ${numbers}`);
      if (p) out.push(p);
    }
  }
  return out.slice(0, 4).map((p) => formatPassage(p));
}

/** Words from the vocabulary closest to a misspelled one, best first. The vocabulary maps each word to how often it is used. */
export function suggestWords(word: string, vocabulary: Map<string, number>, limit = 3): string[] {
  const w = word.toLowerCase();
  if (w.length < 4) return [];
  const found: { word: string; score: number; uses: number }[] = [];
  for (const [v, uses] of vocabulary) {
    if (v.length < 3) continue;
    const d = editDistance(w, v, allowed(w));
    if (d <= allowed(w)) found.push({ word: v, score: d + (v[0] === w[0] ? 0 : 0.5), uses });
  }
  found.sort((a, b) => a.score - b.score || b.uses - a.uses);
  return found.filter((f) => f.score < found[0].score + 1).slice(0, limit).map((f) => f.word);
}
