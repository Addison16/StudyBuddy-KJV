// A map of the Bible lands drawn from a bundled outline: no map tiles, so it works with no connection.
// Drag to move, pinch or scroll to zoom, or use the buttons. The places are listed beside the map
// for keyboard and screen-reader use; the pins only repeat that list.
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { project, type MapOutline, type Place } from '@sb/shared';

type View = { x: number; y: number; w: number; h: number };

const toPath = (rings: number[][], close: boolean) =>
  rings
    .map((r) => {
      let d = '';
      for (let i = 0; i < r.length; i += 2) {
        const [x, y] = project(r[i], r[i + 1]);
        d += `${i ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(3)}`;
      }
      return close ? d + 'Z' : d;
    })
    .join('');

function boxView([w, s, e, n]: [number, number, number, number]): View {
  const [x1, y1] = project(w, n);
  const [x2, y2] = project(e, s);
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** A view that holds every place, with room around them, at the map's shape. */
export function fitView(places: Place[], aspect: number, fallback: View): View {
  if (!places.length) return shape(fallback, aspect);
  const pts = places.map((p) => project(p.x, p.y));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = Math.max(0.9, (maxX - minX) * 1.35);
  const h = Math.max(0.9, (maxY - minY) * 1.35);
  return shape({ x: (minX + maxX) / 2 - w / 2, y: (minY + maxY) / 2 - h / 2, w, h }, aspect);
}

/** Widens or heightens a view to the map's shape, keeping its middle. */
function shape(v: View, aspect: number): View {
  if (!aspect) return v;
  if (v.w / v.h < aspect) {
    const w = v.h * aspect;
    return { ...v, x: v.x - (w - v.w) / 2, w };
  }
  const h = v.w / aspect;
  return { ...v, y: v.y - (h - v.h) / 2, h };
}

const within = (v: View, b: View) => v.x >= b.x && v.y >= b.y && v.x + v.w <= b.x + b.w && v.y + v.h <= b.y + b.h;

const MILES = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];

export function PlaceMap({ outline, places, selected, onSelect, label, className, zoomIn }: {
  outline: MapOutline;
  places: Place[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  label: string;
  className?: string;
  /** Zoom in to a place when it is chosen, not only bring it into view. */
  zoomIn?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const world = useMemo(() => boxView(outline.world), [outline]);
  const near = useMemo(() => boxView(outline.near), [outline]);
  const [view, setView] = useState<View | null>(null);
  const aspect = size.h ? size.w / size.h : 0;
  const key = places.map((p) => p.id).join(',');

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Fit the places whenever the set changes or the map is first measured.
  useEffect(() => {
    if (aspect) setView(fitView(places, aspect, near));
  }, [key, aspect > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // Bring a place chosen from the list into view: once for each choice, including one in the link
  // the map opened with (applied as soon as the map has its first view), never again on a pan.
  const shown = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const p = places.find((x) => x.id === selected);
    if (!p || !view || shown.current === selected) return;
    shown.current = selected;
    const [px, py] = project(p.x, p.y);
    const m = view.w * 0.1;
    if (zoomIn && view.w > 3) {
      const w = 2.4;
      setView({ x: px - w / 2, y: py - (w * view.h) / view.w / 2, w, h: (w * view.h) / view.w });
    } else if (px < view.x + m || px > view.x + view.w - m || py < view.y + m || py > view.y + view.h - m) setView({ ...view, x: px - view.w / 2, y: py - view.h / 2 });
  }, [selected, !!view]); // eslint-disable-line react-hooks/exhaustive-deps

  const detail = !!view && within(view, near);
  const paths = useMemo(
    () => ({
      world: { land: toPath(outline.land, true), lakes: toPath(outline.lakes, true), rivers: toPath(outline.rivers, false) },
      near: { land: toPath(outline.nearLand, true), lakes: toPath(outline.nearLakes, true), rivers: toPath(outline.nearRivers, false) },
    }),
    [outline],
  );
  const layer = detail ? paths.near : paths.world;

  // ---------------------------------------------------------------- moving and zooming
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const scale = () => (view && size.w ? Math.max(view.w / size.w, view.h / size.h) : 1);
  function clamp(v: View): View {
    const w = Math.min(Math.max(v.w, 0.25), world.w * 1.2);
    const h = (w * v.h) / v.w;
    const cx = Math.min(Math.max(v.x + v.w / 2, world.x), world.x + world.w);
    const cy = Math.min(Math.max(v.y + v.h / 2, world.y), world.y + world.h);
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }
  function zoom(f: number, at?: { x: number; y: number }) {
    if (!view) return;
    const ax = at?.x ?? view.x + view.w / 2;
    const ay = at?.y ?? view.y + view.h / 2;
    setView(clamp({ x: ax - (ax - view.x) * f, y: ay - (ay - view.y) * f, w: view.w * f, h: view.h * f }));
  }
  function toMap(cx: number, cy: number) {
    const r = box.current!.getBoundingClientRect();
    const s = scale();
    const v = view!;
    // The drawing is centred in the box (xMidYMid meet).
    return { x: v.x + v.w / 2 + (cx - r.left - r.width / 2) * s, y: v.y + v.h / 2 + (cy - r.top - r.height / 2) * s };
  }
  function down(e: RPointerEvent) {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) moved.current = 0;
  }
  function move(e: RPointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !view) return;
    const s = scale();
    if (pointers.current.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 4) {
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        setView(clamp({ ...view, x: view.x - dx * s, y: view.y - dy * s }));
      }
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.entries()];
      const other = a[0] === e.pointerId ? b[1] : a[1];
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      moved.current += 10;
      if (before > 0 && after > 0) zoom(before / after, toMap((e.clientX + other.x) / 2, (e.clientY + other.y) / 2));
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  function up(e: RPointerEvent) {
    pointers.current.delete(e.pointerId);
  }
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(Math.exp(e.deltaY * 0.0015), toMap(e.clientX, e.clientY));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  // ---------------------------------------------------------------- pins and labels
  const s = scale();
  const r = 6 * s;
  const fs = 13 * s;
  const labels = useMemo(() => {
    if (!view) return new Set<string>();
    // The chosen place first, then the most often named; a label that would sit on another is left off.
    const order = [...places].sort((a, b) => (b.id === selected ? 1 : 0) - (a.id === selected ? 1 : 0) || b.v.length - a.v.length);
    // Pins first, so no label covers another place's pin.
    const taken: [number, number, number, number][] = [];
    const pins = new Map<string, [number, number, number, number]>();
    for (const p of places) {
      if (p.t === 'region' || p.t === 'people group') continue;
      const [x, y] = project(p.x, p.y);
      pins.set(p.id, [x - r, y - r, x + r, y + r]);
    }
    const out = new Set<string>();
    for (const p of order) {
      const [x, y] = project(p.x, p.y);
      if (x < view.x || x > view.x + view.w || y < view.y || y > view.y + view.h) continue;
      const w = p.n.length * fs * 0.56;
      const area = p.t === 'region' || p.t === 'people group';
      const rect: [number, number, number, number] = area ? [x - w / 2, y - fs * 0.6, x + w / 2, y + fs * 0.5] : [x + r * 1.4, y - fs * 0.7, x + r * 1.4 + w, y + fs * 0.5];
      const hit = (t: [number, number, number, number]) => rect[0] < t[2] && rect[2] > t[0] && rect[1] < t[3] && rect[3] > t[1];
      if (p.id !== selected && (taken.some(hit) || [...pins].some(([id, t]) => id !== p.id && hit(t)))) continue;
      taken.push(rect);
      out.add(p.id);
    }
    return out;
  }, [places, view, selected, fs, r]);

  const miles = view && size.w ? MILES.find((m) => m / 69 / s >= size.w / 6) ?? 1000 : 0;

  return (
    <div ref={box} className={`place-map ${className ?? ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {view && (
        <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
          <path className="pm-land" d={layer.land} />
          <path className="pm-lake" d={layer.lakes} />
          <path className="pm-river" d={layer.rivers} />
          {places.map((p) => {
            const [x, y] = project(p.x, p.y);
            const on = p.id === selected;
            const area = p.t === 'region' || p.t === 'people group';
            return (
              <g
                key={p.id}
                className={`pm-place ${on ? 'on' : ''} ${p.sure ? '' : 'unsure'} ${area ? 'area' : ''}`}
                onClick={() => moved.current < 6 && onSelect?.(p.id)}
              >
                <circle cx={x} cy={y} r={r * 2.2} className="pm-hit" />
                {!area && <circle cx={x} cy={y} r={on ? r * 1.3 : r} className="pm-pin" />}
                {(labels.has(p.id) || on) && (
                  <text x={area ? x : x + r * 1.5} y={y + fs * 0.35} fontSize={fs} textAnchor={area ? 'middle' : 'start'} className="pm-label">
                    {p.n}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      <div className="pm-controls">
        <button className="icon-btn" onClick={() => zoom(0.6)} aria-label="Zoom in"><Plus size={18} /></button>
        <button className="icon-btn" onClick={() => zoom(1 / 0.6)} aria-label="Zoom out"><Minus size={18} /></button>
        <button className="icon-btn" onClick={() => aspect && setView(fitView(places, aspect, near))} aria-label="Show all the places"><Maximize2 size={16} /></button>
      </div>
      {miles > 0 && (
        <div className="pm-scale" aria-hidden>
          <i style={{ width: `${miles / 69 / s}px` }} />
          <span>{miles} miles</span>
        </div>
      )}
    </div>
  );
}
