// The device's own voice, used when no recording reads the chapter (the Apocrypha, a server built without
// recordings) or when someone chooses it in Settings. Browsers start with whatever voice the system lists
// first, which is often the flattest one on the device. This picks the most natural English voice the
// device has (Edge's "Natural" voices, Apple's Premium and Enhanced voices, Google's voices), and reads one
// verse at a time with a short pause between verses, which sounds less like a machine and avoids Chrome's
// habit of going silent part way through a long utterance.
import { useEffect, useSyncExternalStore } from 'react';

const VOICE_KEY = 'sb-device-voice';

// ---------------------------------------------------------------- the voices on this device

let voices: SpeechSynthesisVoice[] = [];
const subs = new Set<() => void>();
let version = 0;
const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

function load() {
  if (!supported()) return;
  const next = speechSynthesis.getVoices();
  if (next.length === voices.length && next.every((v, i) => v.voiceURI === voices[i]?.voiceURI)) return;
  voices = next;
  version++;
  subs.forEach((f) => f());
}
if (supported()) {
  load();
  // Most browsers fill the list a moment after the page loads, and again when online voices arrive.
  speechSynthesis.addEventListener?.('voiceschanged', load);
}

/** English voices on this device, the most natural first. */
export function englishVoices(): SpeechSynthesisVoice[] {
  return voices.filter((v) => /^en([-_]|$)/i.test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));
}

export function useVoices(): SpeechSynthesisVoice[] {
  useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => version);
  useEffect(load, []);
  return englishVoices();
}

// Apple's novelty voices and the old formant synthesisers: never chosen on their own.
const NOVELTY = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|grandma|grandpa|rocko|shelley|flo|eddy|reed|sandy)\b/i;
const ROBOTIC = /espeak|mbrola|pico|festival/i;

/**
 * How natural a voice sounds, from what its name and listing say. Neural voices are named that way by
 * Microsoft ("Natural", "Online"), Apple ("Premium", "Enhanced", Siri) and Google ("Google US English").
 */
export function voiceScore(v: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService' | 'voiceURI'>): number {
  const n = `${v.name} ${v.voiceURI}`;
  let s = 0;
  if (/natural|neural|wavenet|journey|studio/i.test(n)) s += 60;
  else if (/premium/i.test(n)) s += 55;
  else if (/siri/i.test(n)) s += 50;
  else if (/enhanced/i.test(n)) s += 45;
  else if (/online/i.test(n)) s += 40;
  else if (/^google/i.test(v.name)) s += 30;
  // Apple's better standard voices.
  else if (/\b(samantha|daniel|karen|moira|tessa|serena|ava|allison|susan|tom|evan|nathan|joelle|noelle|zoe|oliver|arthur|martha|catherine|gordon)\b/i.test(v.name)) s += 20;
  if (/compact|desktop/i.test(n)) s -= 10;
  if (NOVELTY.test(v.name)) s -= 80;
  if (ROBOTIC.test(n)) s -= 60;
  if (/^en[-_](US|GB)/i.test(v.lang)) s += 4;
  else if (/^en[-_](AU|IE|CA|NZ)/i.test(v.lang)) s += 2;
  return s;
}

/** True when a voice sounds natural enough that the device needs no tip on getting a better one. */
export const isNatural = (v: SpeechSynthesisVoice | null | undefined) => !!v && voiceScore(v) >= 40;

/** The voice chosen on this device ('' = the best one automatically). Kept per device, because each has its own voices. */
export function chosenVoiceURI(): string {
  try {
    return localStorage.getItem(VOICE_KEY) ?? '';
  } catch {
    return '';
  }
}
export function chooseVoice(uri: string) {
  try {
    if (uri) localStorage.setItem(VOICE_KEY, uri);
    else localStorage.removeItem(VOICE_KEY);
  } catch {
    // Private browsing: the choice lasts until the page closes.
  }
  version++;
  subs.forEach((f) => f());
}
export function useChosenVoice(): string {
  useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => version);
  return chosenVoiceURI();
}

/** The voice that will read: the one chosen, or the most natural English voice on this device. */
export function currentVoice(): SpeechSynthesisVoice | null {
  const list = englishVoices();
  const uri = chosenVoiceURI();
  return (uri && list.find((v) => v.voiceURI === uri)) || list.find((v) => voiceScore(v) > -40) || list[0] || null;
}

// ---------------------------------------------------------------- what is said

const ORDINAL: Record<string, string> = { '1': 'First', '2': 'Second', '3': 'Third' };

/** "1 Kings" is read "First Kings". */
export function spokenBook(name: string): string {
  return name.replace(/^([123]) /, (_, d: string) => `${ORDINAL[d]} `);
}

/**
 * Verse text as a voice should read it. LORD, GOD and inscriptions such as MENE, MENE, TEKEL are printed
 * in capitals, which some voices spell out letter by letter. Brackets and pilcrows are dropped.
 */
export function spokenText(t: string): string {
  return t
    .replace(/[¶\[\]]/g, '')
    .replace(/\b([A-Z])([A-Z]+)\b/g, (_, a: string, b: string) => a + b.toLowerCase())
    .replace(/\s+/g, ' ')
    .trim();
}

/** Splits a long verse at its colons and semicolons, so no single piece runs long enough for a voice to stall. */
export function pieces(t: string, max = 220): string[] {
  if (t.length <= max) return [t];
  const parts = t.split(/(?<=[;:])\s+/);
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && out[out.length - 1].length + p.length + 1 <= max) out[out.length - 1] += ` ${p}`;
    else out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------- reading

export interface SpeakItem {
  /** The verse number, or 0 for the chapter heading. */
  n: number;
  text: string;
}

export interface SpeakOptions {
  rate?: number;
  /** Called as each verse begins. */
  onVerse?: (n: number) => void;
  /** Called once, when the last verse ends (heard = true) or reading stops (heard = false). */
  onDone?: (heard: boolean) => void;
}

let run = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Stops whatever the device voice is reading. */
export function stopSpeech() {
  run++;
  clearTimeout(timer);
  if (supported()) speechSynthesis.cancel();
}

/** Reads the items one after another, with a short pause between verses. Returns false when this device has no voice. */
export function speak(items: SpeakItem[], opts: SpeakOptions = {}): boolean {
  if (!supported()) return false;
  stopSpeech();
  const me = run;
  const voice = currentVoice();
  const rate = opts.rate ?? 1;
  // Each verse is read in pieces; the queue keeps which verse a piece belongs to.
  const queue = items.flatMap((it) => pieces(spokenText(it.text)).map((text, i) => ({ n: it.n, text, first: i === 0 })));
  let i = 0;
  let finished = false;
  const done = (heard: boolean) => {
    if (finished) return;
    finished = true;
    opts.onDone?.(heard);
  };
  const next = () => {
    if (me !== run) return done(false);
    const q = queue[i++];
    if (!q) return done(true);
    const u = new SpeechSynthesisUtterance(q.text);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    } else u.lang = 'en-GB';
    u.rate = rate;
    u.pitch = 1;
    u.onstart = () => {
      if (me === run && q.first) opts.onVerse?.(q.n);
    };
    u.onend = () => {
      if (me !== run) return done(false);
      // A breath between verses, a shorter one inside a verse, and a longer one after the heading.
      const pause = q.n === 0 ? 650 : queue[i]?.first ? 320 : 120;
      timer = setTimeout(next, pause / rate);
    };
    // Stopping shows up here too, as "interrupted" or "canceled". Either way the chapter was not heard.
    u.onerror = () => done(false);
    speechSynthesis.speak(u);
  };
  // Chrome sometimes holds a fresh queue paused after cancel().
  speechSynthesis.resume?.();
  next();
  return true;
}

/** Reads one sample line, for trying a voice in Settings. */
export function preview(uri: string, rate = 1) {
  if (!supported()) return;
  stopSpeech();
  const v = englishVoices().find((x) => x.voiceURI === uri) ?? currentVoice();
  const u = new SpeechSynthesisUtterance('For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.');
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  }
  u.rate = rate;
  speechSynthesis.speak(u);
}

/** A short tip for getting a natural voice on this kind of device, or null when no tip fits. */
export function betterVoiceTip(): string | null {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document)) return 'On iPhone and iPad, open Settings, Accessibility, Spoken Content, Voices, English, and download a voice marked Enhanced or Premium. It shows up here after you reopen Study Buddy.';
  if (/Macintosh/.test(ua)) return 'On a Mac, open System Settings, Accessibility, Spoken Content, System voice, Manage Voices, and download a Premium or Enhanced English voice. Then reopen this page.';
  if (/Android/.test(ua)) return 'On Android, open Settings, Accessibility, Text-to-speech, choose Speech Services by Google, and install a higher quality English voice.';
  if (/Edg\//.test(ua)) return null;
  if (/Windows/.test(ua)) return 'On Windows, Microsoft Edge has natural-sounding online voices built in. Open Study Buddy in Edge to use them.';
  return null;
}
