import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Star } from 'lucide-react';
import { positionKey } from '../lib/plan';

type Point = { x: number; y: number };
const clamp = (v: number) => Math.max(0, Math.min(1, v));
export function readPosition(raw: string | null): Point {
  try {
    const p = JSON.parse(raw ?? 'null');
    if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) return { x: clamp(p.x), y: clamp(p.y) };
  } catch { /* use default */ }
  return { x: 1, y: .88 };
}

export function ChatDot({ user, open, pending, label }: { label: string; user: string; open: () => void; pending: boolean }) {
  const key = positionKey(user);
  const frame = useRef<HTMLDivElement>(null);
  const [point, setPoint] = useState(() => readPosition(localStorage.getItem(key)));
  const gesture = useRef<{ id: number; start: Point; pos: Point; moved: boolean } | null>(null);
  const suppress = useRef(false);
  const last = useRef(point);
  const move = (p: Point, save = false) => {
    const v = { x: clamp(p.x), y: clamp(p.y) };
    last.current = v;
    setPoint(v);
    if (save) localStorage.setItem(key, JSON.stringify(v));
  };
  useEffect(() => {
    const viewport = window.visualViewport;
    const fit = () => {
      const node = frame.current;
      if (node && viewport) {
        node.style.setProperty('--chat-inset', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
        node.style.setProperty('--chat-top', Math.max(0, viewport.offsetTop) + 'px');
      }
    };
    fit();
    viewport?.addEventListener('resize', fit);
    viewport?.addEventListener('scroll', fit);
    return () => {
      viewport?.removeEventListener('resize', fit);
      viewport?.removeEventListener('scroll', fit);
    };
  }, []);
  return <div className="chat-frame no-print" ref={frame}>
    <button type="button" className={'chat-dot' + (pending ? ' waiting' : '')}
      aria-label={`Open ${label} chat`} aria-haspopup="dialog"
      title={`${label} · Drag to move, or use the arrow keys`}
      style={{left: point.x * 100 + '%', top: point.y * 100 + '%'}}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        suppress.current = false;
        gesture.current = { id: e.pointerId, start: { x: e.clientX, y: e.clientY }, pos: point, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId) return;
        const dx = e.clientX - g.start.x, dy = e.clientY - g.start.y;
        if (!g.moved && Math.hypot(dx, dy) < 7) return;
        g.moved = true;
        const rect = frame.current!.getBoundingClientRect();
        move({ x: g.pos.x + dx / Math.max(1, rect.width), y: g.pos.y + dy / Math.max(1, rect.height) });
      }}
      onPointerUp={e => {
        if (gesture.current?.id !== e.pointerId) return;
        suppress.current = gesture.current.moved;
        if (suppress.current) move(last.current, true);
        gesture.current = null;
      }}
      onLostPointerCapture={() => { gesture.current = null; }}
      onPointerCancel={() => { gesture.current = null; }}
      onClick={e => {
        if (suppress.current && e.detail !== 0) { suppress.current = false; return; }
        open();
      }}
      onKeyDown={e => {
        if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        const steps: Record<string, Point> = {
          ArrowLeft: { ...point, x: point.x - .08 }, ArrowRight: { ...point, x: point.x + .08 },
          ArrowUp: { ...point, y: point.y - .08 }, ArrowDown: { ...point, y: point.y + .08 },
          Home: { x: 0, y: 0 }, End: { x: 1, y: 1 },
        };
        move(steps[e.key], true);
      }}>
      <MessageCircle size={26} strokeWidth={1.8} aria-hidden />
      <Star className="dot-star" size={11} strokeWidth={1.6} fill="currentColor" aria-hidden />
    </button>
  </div>;
}
