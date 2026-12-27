import { useMotionSettings } from '../lib/motion';
// The player for human-voice readings. It sits above the tab bar while you read, plays the chapter on
// screen from its LibriVox recording, and goes on to the next chapter when one ends. Chapters that share
// a file follow on without a pause, because the player only moves the page, not the sound.
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CloudDownload, Pause, Play, RotateCcw, RotateCw, X, Check } from 'lucide-react';
import type { AudioEntry, Book } from '@sb/shared';
import { bookFiles, bookKept, keepBook, useAudioIndex, useKeepState } from '../lib/audio';
import { fmtBytes } from '../lib/api';

const SPEEDS = [1, 1.25, 1.5, 0.75];

export function ListenBar(props: {
  /** Hidden while verse tools are open; it keeps playing. */
  tucked?: boolean;
  book: Book; ch: number; entry: AudioEntry;
  /** Called when the chapter has been heard to its end, before moving on. */
  onHeard: (book: string, ch: number) => void;
  /** Go to the next chapter. Returns false at the end of the Bible. */
  onNext: () => boolean;
  onClose: () => void;
}) {
  const { book, ch, entry } = props;
  const idx = useAudioIndex();
  const { keep } = useKeepState();
  const audio = useRef<HTMLAudioElement>(null);
  const { reduce, duration } = useMotionSettings('animatePanels');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [pos, setPos] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // Whether this chapter was played from its start, so reaching its end counts it as heard.
  const fromStart = useRef(true);
  const done = useRef(false);
  const start = entry.s ?? 0;
  const end = entry.e;

  // Load the chapter's file, or carry on in the same file when the next chapter follows in it.
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    done.current = false;
    setError(null);
    const same = a.src === entry.u && Math.abs(a.currentTime - start) < 3;
    if (same) {
      fromStart.current = true;
      return;
    }
    const wasPlaying = !a.paused || autoplay.current;
    autoplay.current = false;
    if (a.src !== entry.u) a.src = entry.u;
    const seek = () => {
      a.currentTime = start;
      fromStart.current = true;
      if (wasPlaying) void a.play().catch(() => undefined);
    };
    if (a.readyState >= 1) seek();
    else a.addEventListener('loadedmetadata', seek, { once: true });
    return () => a.removeEventListener('loadedmetadata', seek);
  }, [entry.u, start, book.id, ch]); // eslint-disable-line react-hooks/exhaustive-deps

  const autoplay = useRef(true);
  useEffect(() => {
    const a = audio.current;
    if (a) a.playbackRate = speed;
  }, [speed]);

  // Lock screen and headphone controls.
  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    ms.metadata = new MediaMetadata({ title: `${book.name} ${ch}`, artist: entry.r, album: 'King James Bible, LibriVox' });
    ms.setActionHandler('play', () => void audio.current?.play());
    ms.setActionHandler('pause', () => audio.current?.pause());
    ms.setActionHandler('seekbackward', () => skip(-15));
    ms.setActionHandler('seekforward', () => skip(15));
    ms.setActionHandler('nexttrack', () => finish(false));
    return () => {
      for (const a of ['play', 'pause', 'seekbackward', 'seekforward', 'nexttrack'] as const) ms.setActionHandler(a, null);
    };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  /** Moves on to the next chapter. `ended` is true when the file itself ran out: the player is paused by then, but it was playing, so the next chapter plays on. */
  function finish(heard: boolean, ended = false) {
    if (done.current) return;
    done.current = true;
    if (heard && fromStart.current) props.onHeard(book.id, ch);
    autoplay.current = ended || !audio.current?.paused;
    if (!props.onNext()) {
      audio.current?.pause();
      setPlaying(false);
    }
  }
  function onTime() {
    const a = audio.current!;
    setPos(a.currentTime);
    if (end !== undefined && a.currentTime >= end) finish(true);
  }
  function skip(by: number) {
    const a = audio.current;
    if (!a) return;
    const to = Math.max(start, a.currentTime + by);
    if (by < 0 && a.currentTime - start > 30) fromStart.current = fromStart.current && true;
    if (by > 0) fromStart.current = false;
    a.currentTime = to;
  }
  function toggle() {
    const a = audio.current!;
    if (a.paused) void a.play().catch((e) => setError((e as Error).message));
    else a.pause();
  }

  const length = (end ?? (audio.current?.duration || 0)) - start;
  const shown = Math.max(0, pos - start);
  const pct = length > 0 ? Math.min(100, (shown / length) * 100) : 0;
  const k = keep[book.id];
  const kept = bookKept(idx, book.id);
  const files = idx ? bookFiles(idx, book.id).length : 0;

  return (
    <motion.div
      className={`listen-bar ${props.tucked ? 'is-tucked' : ''}`}
      aria-hidden={props.tucked || undefined}
      role="region"
      aria-label={`Listening to ${book.name} ${ch}`}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration(0.2) }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
    >
      <audio
        ref={audio}
        crossOrigin="anonymous"
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={onTime}
        onEnded={() => finish(true, true)}
        onError={() => setError(navigator.onLine ? 'This recording could not be played.' : 'You are offline, and this book is not kept on this device.')}
      />
      <div className="row between" style={{ gap: 8 }}>
        <div className="grow" style={{ minWidth: 0 }}>
          <strong className="listen-title">{book.name} {ch}</strong>
          <span className="tiny quiet listen-by">Read by {entry.r} · LibriVox{entry.approx ? ' · starts near the chapter' : ''}</span>
        </div>
        <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={props.onClose} aria-label="Stop listening">
          <X size={18} />
        </button>
      </div>
      <div className="listen-track" aria-hidden><i style={{ width: `${pct}%` }} /></div>
      <div className="row between listen-controls">
        <span className="tiny quiet listen-time">{fmt(shown)}{length > 0 ? ` / ${fmt(length)}` : ''}</span>
        <div className="row" style={{ gap: 4 }}>
          <button className="icon-btn" onClick={() => skip(-15)} aria-label="Back 15 seconds"><RotateCcw /></button>
          <button className="icon-btn listen-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause /> : <Play />}</button>
          <button className="icon-btn" onClick={() => skip(15)} aria-label="Forward 15 seconds"><RotateCw /></button>
        </div>
        <button className="btn small" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={`Speed ${speed} times. Change speed`}>{speed}×</button>
      </div>
      {error && <p className="small" style={{ color: 'var(--danger, #b42318)', margin: 0 }}>{error}</p>}
      <div className="row between listen-keep">
        {kept ? (
          <span className="tiny quiet"><Check size={14} aria-hidden /> {book.name} plays offline on this device</span>
        ) : k?.status === 'saving' ? (
          <span className="grow">
            <span className="tiny quiet">Keeping {book.name}: file {Math.min(k.files + 1, k.of)} of {k.of}, {fmtBytes(k.loaded)}</span>
            <span className="progress" role="progressbar" aria-valuenow={Math.round((k.files / Math.max(1, k.of)) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Keeping ${book.name} for offline`}>
              <i style={{ width: `${k.total ? Math.min(100, (k.loaded / k.total) * 100) : (k.files / Math.max(1, k.of)) * 100}%` }} />
            </span>
          </span>
        ) : (
          <button className="btn small ghost" onClick={() => idx && void keepBook(idx, book.id)} disabled={!idx || !('caches' in window)}>
            <CloudDownload aria-hidden /> Keep {book.name} for offline{files ? ` (${files} ${files === 1 ? 'file' : 'files'})` : ''}
          </button>
        )}
        {k?.status === 'error' && <span className="tiny" style={{ color: '#b42318' }}>{k.error}</span>}
      </div>
    </motion.div>
  );
}

function fmt(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}
