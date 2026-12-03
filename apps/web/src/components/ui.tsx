import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link, useNavigate } from 'react-router';
import { Check, CloudOff, Lightbulb, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import { DEPTHS, findRefs, readerPath, type Passage } from '@sb/shared';
import { useSaveState } from '../lib/sync';
import { markHint, usePrefs } from '../lib/prefs';

// ---------------------------------------------------------------- depth meter

export function DepthMeter({ depth, label = true }: { depth: number; label?: boolean }) {
  const d = DEPTHS[Math.max(1, Math.min(4, depth)) - 1];
  return (
    <span className="depth" title={`Depth ${d.n} of 4: ${d.name}`}>
      <svg width="52" height="14" viewBox="0 0 52 14" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <path key={i} className={`wave ${i < depth ? 'on' : ''}`} d={`M${i * 13 + 1} 9 q3 -6 5.5 0 t5.5 0`} fill="none" strokeWidth="2.2" strokeLinecap="round" />
        ))}
      </svg>
      {label && <span>{d.name}</span>}
      {!label && <span className="sr-only">Depth: {d.name}</span>}
    </span>
  );
}

export function ReviewBadge({ status, by, at }: { status: 'draft' | 'reviewed'; by?: string; at?: string }) {
  return status === 'reviewed' ? (
    <span className="badge reviewed" title={by ? `Reviewed by ${by}${at ? ` on ${at}` : ''}` : 'Reviewed'}>
      <Check size={12} aria-hidden /> Reviewed{by ? ` by ${by}` : ''}
    </span>
  ) : (
    <span className="badge draft" title="Written first, waiting for a person to review it">Draft</span>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Lines({ n = 6 }: { n?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="skeleton" style={{ width: `${70 + ((i * 37) % 30)}%` }} />
      ))}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div className="error-box" role="alert">
      {(error as Error).message ?? String(error)}
    </div>
  );
}

// ---------------------------------------------------------------- scripture references in plain text

/** Shows text with every Bible reference turned into a link to the reader. */
export function RefText({ text, onRef }: { text: string; onRef?: (p: Passage, label: string) => void }) {
  const navigate = useNavigate();
  const refs = findRefs(text).filter((r) => r.passage);
  if (!refs.length) return <>{text}</>;
  const out: ReactNode[] = [];
  let at = 0;
  refs.forEach((r, i) => {
    if (r.index < at) return;
    out.push(text.slice(at, r.index));
    out.push(
      <button key={i} type="button" className="reflink" onClick={() => (onRef ? onRef(r.passage!, r.text) : navigate(readerPath(r.passage!.start)))}>
        {r.text}
      </button>,
    );
    at = r.index + r.length;
  });
  out.push(text.slice(at));
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
}

/** Plain teaching text: blank lines make paragraphs, and references become links. */
export function Prose({ text, onRef }: { text: string; onRef?: (p: Passage, label: string) => void }) {
  return (
    <div className="prose">
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i}>
          <RefText text={para} onRef={onRef} />
        </p>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- sheets

export function Sheet({ open, onClose, title, children, center, label, wide }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; center?: boolean; label?: string; wide?: boolean }) {
  const reduce = useReducedMotion();
  const narrow = useMedia('(max-width: 639px)');
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    // Focus moves into the sheet: the first field if there is one, otherwise the sheet itself.
    const t = setTimeout(() => {
      const root = ref.current;
      if (!root || root.contains(document.activeElement)) return;
      const target = root.querySelector<HTMLElement>('.sheet-body [autofocus], .sheet-body [contenteditable="true"], .sheet-body textarea, .sheet-body input:not([type=checkbox]):not([type=radio])');
      (target ?? root).focus();
    }, 80);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, [open]);
  const from = reduce ? { opacity: 0 } : center ? { opacity: 0, scale: 0.97 } : narrow ? { y: '100%' } : { x: '100%' };
  const to = reduce ? { opacity: 1 } : center ? { opacity: 1, scale: 1 } : narrow ? { y: 0 } : { x: 0 };
  return (
    <AnimatePresence>
      {open && (
        <Fragment>
          <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
          <motion.div
            ref={ref}
            className={`sheet ${center ? 'center' : ''}`}
            style={wide && !narrow ? { width: 'min(640px, 96vw)' } : undefined}
            role="dialog"
            tabIndex={-1}
            aria-modal="true"
            aria-label={label ?? (typeof title === 'string' ? title : undefined)}
            initial={from}
            animate={to}
            exit={from}
            transition={reduce ? { duration: 0.12 } : { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 }}
          >
            <div className="grab" aria-hidden />
            <div className="sheet-head">
              <h2>{title}</h2>
              <button className="icon-btn" onClick={onClose} aria-label="Close">
                <X />
              </button>
            </div>
            <div className="sheet-body">{children}</div>
          </motion.div>
        </Fragment>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------- toasts with undo

interface Toast { id: number; text: string; action?: { label: string; run: () => void }; ms: number }
let toasts: Toast[] = [];
let nextToast = 1;
const toastSubs = new Set<() => void>();
const emitToasts = () => toastSubs.forEach((f) => f());
export function toast(text: string, action?: Toast['action'], ms = 5000) {
  const t = { id: nextToast++, text, action, ms };
  toasts = [...toasts.slice(-2), t];
  emitToasts();
  setTimeout(() => dismiss(t.id), ms);
}
function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emitToasts();
}
export function Toaster() {
  const list = useSyncExternalStore((f) => (toastSubs.add(f), () => toastSubs.delete(f)), () => toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div key={t.id} className="toast" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.18 }}>
            <span className="grow">{t.text}</span>
            {t.action && (
              <button
                onClick={() => {
                  t.action!.run();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------- the saving pill

export function SavePill() {
  const s = useSaveState();
  const label = s.status === 'saved' ? 'Saved' : s.status === 'saving' ? 'Saving' : s.status === 'offline' ? 'Offline, kept here' : 'Not saved yet';
  return (
    <span className={`pill ${s.status}`} role="status" aria-live="polite" title={s.status === 'error' ? s.message : s.pending ? `${s.pending} change${s.pending === 1 ? '' : 's'} waiting` : undefined}>
      {s.status === 'saved' && <Check aria-hidden />}
      {s.status === 'saving' && <LoaderCircle className="ring-spin" aria-hidden />}
      {s.status === 'offline' && <CloudOff aria-hidden />}
      {s.status === 'error' && <TriangleAlert aria-hidden />}
      <span>{label}</span>
    </span>
  );
}

// ---------------------------------------------------------------- one hint at a time

let shownHint: string | null = null;
export function Hint({ id, children }: { id: string; children: ReactNode }) {
  const prefs = usePrefs();
  const [mine, setMine] = useState(false);
  useEffect(() => {
    if (!prefs.hints || prefs.seenHints.includes(id)) return;
    if (shownHint && shownHint !== id) return;
    shownHint = id;
    setMine(true);
    return () => {
      if (shownHint === id) shownHint = null;
    };
  }, [id, prefs.hints, prefs.seenHints]);
  if (!mine || !prefs.hints || prefs.seenHints.includes(id)) return null;
  return (
    <div className="note-box row" style={{ alignItems: 'flex-start', margin: '8px 0 16px' }}>
      <Lightbulb size={18} style={{ flex: 'none', marginTop: 2, color: 'var(--accent)' }} aria-hidden />
      <div className="grow">{children}</div>
      <button
        className="btn ghost small"
        onClick={() => {
          shownHint = null;
          markHint(id);
        }}
      >
        Got it
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- small helpers

export function useMedia(q: string) {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    on();
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Study Buddy` : 'Study Buddy';
  }, [title]);
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  // Fade whichever edge has more tabs hidden past it, so a cut-off row reads as "scroll for more".
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      el.classList.toggle('more-start', el.scrollLeft > 1);
      el.classList.toggle('more-end', el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    return () => { el.removeEventListener('scroll', update); ro?.disconnect(); };
  }, [items.length]);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value]);
  return (
    <div className="tabs" role="tablist" aria-label={label} ref={ref}>
      {items.map((it) => (
        <button key={it.id} role="tab" aria-selected={value === it.id} onClick={() => onChange(it.id)}>
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Seg<T extends string | number>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map((it) => (
        <button key={String(it.id)} type="button" aria-pressed={value === it.id} onClick={() => onChange(it.id)}>
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="btn ghost small" style={{ marginLeft: -12 }}>
      ← {children}
    </Link>
  );
}

export function Logo({ size = 48 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#7B2D26" />
      <path d="M14 18c7-3 13-2 18 2v28c-5-4-11-5-18-2z" fill="#FAF6EE" />
      <path d="M50 18c-7-3-13-2-18 2v28c5-4 11-5 18-2z" fill="#F0E6CF" />
      <path d="M32 20v28" stroke="#7B2D26" strokeWidth="1.5" />
    </svg>
  );
}
