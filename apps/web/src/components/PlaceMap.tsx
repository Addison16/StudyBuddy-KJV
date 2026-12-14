// A map of the Bible lands drawn from a bundled outline: no map tiles, so it works with no connection.
// Drag to move, pinch or scroll to zoom, or use the buttons. The places are listed beside the map
// for keyboard and screen-reader use; the pins only repeat that list.
import { useEffect, useEffectEvent, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { project, type MapOutline, type Place } from '@sb/shared';

type Point = { x: number; y: number };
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

// Map the point under the old midpoint to the new one. Clamp the zoom before
// calculating the position so a pinch at either limit cannot drift sideways.
export function moveMap(v: View, world: View, before: Point, after: Point, factor: number): View {
  const w = Math.min(Math.max(v.w * factor, 0.25), world.w * 1.2);
  const h = w * v.h / v.w;
  const x = v.x + before.x * v.w - after.x * w;
  const y = v.y + before.y * v.h - after.y * h;
  const bound = (origin: number, span: number, start: number, length: number) =>
    Math.max(start - span / 2, Math.min(start + length - span / 2, origin));
  return { x: bound(x, w, world.x, world.w), y: bound(y, h, world.y, world.h), w, h };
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
  const [interactive, setInteractive] = useState(className !== 'in-panel');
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
  // A resize (including rotation) keeps the current centre and zoom. A changed
  // set and a new selection must be applied together, even on the first frame.
  const previous = useRef({ key: '', selected: '' });
  useEffect(() => {
    if (!aspect) return;
    const reset = previous.current.key !== key;
    const choose = reset || previous.current.selected !== selected;
    previous.current = { key, selected: selected ?? '' };
    setView(old => {
      let v = reset || !old ? fitView(places, aspect, near) : old;
      const h = v.w / aspect;
      if (Math.abs(h - v.h) > 1e-7) v = { ...v, y: v.y + (v.h - h) / 2, h };
      const p = choose && places.find(x => x.id === selected);
      if (!p) return v;
      const [px, py] = project(p.x, p.y);
      const w = zoomIn && v.w > 3 ? 2.4 : v.w;
      if (w === v.w && Math.abs(px - v.x - w / 2) < w * .4 && Math.abs(py - v.y - h / 2) < h * .4) return v;
      return { x: px - w / 2, y: py - w / aspect / 2, w, h: w / aspect };
    });
  }, [key, aspect, selected, near, zoomIn]); // places are identified by key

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
  const pointers = useRef(new Map<number, Point>());
  const tap = useRef<(Point & { id?: string }) | null>(null);
  const frame = useRef(0);
  const pending = useRef<View | null>(null);
  const scale = () => (view && size.w ? Math.max(view.w / size.w, view.h / size.h) : 1);
  function clearMotion() {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    pending.current = null;
    pointers.current.clear();
    tap.current = null;
  }
  useEffect(() => {
    window.addEventListener('blur', clearMotion);
    return () => { clearMotion(); window.removeEventListener('blur', clearMotion); };
  }, [interactive, aspect, key, selected]);

  function point(x: number, y: number) {
    const el = box.current!;
    const rect = el.getBoundingClientRect();
    return { x: (x - rect.left - el.clientLeft) / el.clientWidth, y: (y - rect.top - el.clientTop) / el.clientHeight };
  }
  function zoom(f: number, at = { x: .5, y: .5 }) {
    setView(v => v && moveMap(v, world, at, at, f));
  }
  function down(e: RPointerEvent<SVGSVGElement>) {
    if (!view || e.button !== 0 || pointers.current.size >= 2) return;
    const p = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, p);
    const id = (e.target as Element).closest<SVGGElement>('[data-place]')?.dataset.place;
    tap.current = pointers.current.size === 1 ? { ...p, id } : null;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: RPointerEvent<SVGSVGElement>) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !view) return;
    const next = { x: e.clientX, y: e.clientY };
    const origin = tap.current;
    if (origin && Math.hypot(origin.x - next.x, origin.y - next.y) < 7) return;
    tap.current = null;
    if (!interactive && e.pointerType === 'touch') return;
    pointers.current.set(e.pointerId, next);
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    const centre = (p: Point) => other ? point((p.x + other.x) / 2, (p.y + other.y) / 2) : point(p.x, p.y);
    const distance = (p: Point) => other ? Math.max(12, Math.hypot(p.x - other.x, p.y - other.y)) : 1;
    pending.current = moveMap(pending.current ?? view, world, centre(prev), centre(next), distance(prev) / distance(next));
    // Keep all pointer samples, including both fingers, with one SVG update per frame.
    if (!frame.current) frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (pending.current) setView(pending.current);
    });
  }
  function up(e: RPointerEvent<SVGSVGElement>) {
    if (!pointers.current.delete(e.pointerId)) return;
    const start = tap.current;
    tap.current = null;
    if (e.type === 'pointerup' && start?.id && Math.hypot(start.x - e.clientX, start.y - e.clientY) < 7) {
      const group = groups.find(g => g.pin.id === start.id);
      if (group && group.count > 1 && view && interactive) {
        const [x, y] = project(group.pin.x, group.pin.y);
        setView(moveMap(view, world, { x: (x - view.x) / view.w, y: (y - view.y) / view.h }, { x: .5, y: .5 }, .35));
      } else if (group?.count === 1) onSelect?.(start.id);
    }
    if (!pointers.current.size && pending.current) {
      setView(pending.current);
      clearMotion();
    }
  }
  const onWheel = useEffectEvent((e: WheelEvent) => {
    if (!view || (!interactive && window.matchMedia('(any-pointer: coarse)').matches)) return;
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.0015), point(e.clientX, e.clientY));
  });
  useEffect(() => {
    const el = box.current!;
    const wheel = (event: WheelEvent) => onWheel(event);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  // ---------------------------------------------------------------- pins and labels
  const s = scale();
  const r = 6 * s;
  const fs = 13 * s;
  // At overview scale a stack of overlapping hit targets would select the
  // last town drawn, regardless of which town's name was tapped.
  const groups = useMemo(() => {
    const result: { pin: Place; count: number }[] = [];
    for (const p of places) {
      const [x, y] = project(p.x, p.y);
      const match = zoomIn && view && view.w > .26 && p.id !== selected && result.find(({ pin }) => {
        if (pin.id === selected) return false;
        const [px, py] = project(pin.x, pin.y);
        return Math.hypot(px - x, py - y) < s * 27;
      });
      if (match) match.count++;
      else result.push({ pin: p, count: 1 });
    }
    return result.sort((a, b) => Number(a.pin.id === selected) - Number(b.pin.id === selected));
  }, [places, selected, s, zoomIn, view?.w]);
  const labels = useMemo(() => {
    if (!view) return new Set<string>();
    // The chosen place first, then the most often named; a label that would sit on another is left off.
    const order = groups.filter(g => g.count === 1).map(g => g.pin).sort((a, b) => (b.id === selected ? 1 : 0) - (a.id === selected ? 1 : 0) || b.v.length - a.v.length);
    // Pins first, so no label covers another place's pin.
    const taken: [number, number, number, number][] = [];
    const pins = new Map<string, [number, number, number, number]>();
    for (const { pin: p, count } of groups) {
      if (count > 1) {
        const [x, y] = project(p.x, p.y);
        pins.set(p.id, [x - 2*r, y - 2*r, x + 2*r, y + 2*r]);
        continue;
      }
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
  }, [groups, view, selected, fs, r]);

  const miles = view && size.w ? MILES.find((m) => m / 69 / s >= size.w / 6) ?? 1000 : 0;

  return (
    <div className="map-frame">
      <div className="row between map-mode">
        <span className="tiny quiet">{interactive ? 'Drag to move · Pinch to zoom' : 'Swipe to scroll · Tap a place'}</span>
        <button type="button" className="btn small" onClick={() => setInteractive(v => !v)}>{interactive ? 'Scroll page' : 'Move map'}</button>
      </div>
    <div ref={box} className={`place-map ${className ?? ''}${interactive ? ' moving' : ''}`}>
      {view && (
        <svg onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onLostPointerCapture={up} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
          <path className="pm-land" d={layer.land} />
          <path className="pm-lake" d={layer.lakes} />
          <path className="pm-river" d={layer.rivers} />
          {groups.map(({ pin: p, count }) => {
            const [x, y] = project(p.x, p.y);
            if (count > 1) return <g key={p.id} className="pm-place pm-group" data-place={p.id}>
              <circle cx={x} cy={y} r={r * 3} className="pm-hit" />
              <circle cx={x} cy={y} r={r * 2} className="pm-pin" />
              <text x={x} y={y + fs * .34} fontSize={fs * .93} textAnchor="middle">{count}</text>
            </g>;
            const on = p.id === selected;
            const area = p.t === 'region' || p.t === 'people group';
            return (
              <g
                key={p.id}
                className={`pm-place ${on ? 'on' : ''} ${p.sure ? '' : 'unsure'} ${area ? 'area' : ''}`}
                data-place={p.id}
              >
                <circle cx={x} cy={y} r={r * 2.6} className="pm-hit" />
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
      {groups.some(g => g.count > 1) && <span className="pm-hint tiny">{interactive ? 'Tap a number to zoom' : 'Move map to zoom'}</span>}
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
    </div>
  );
}
