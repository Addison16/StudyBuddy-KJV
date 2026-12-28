import { useEffect, useEffectEvent, useRef, useState } from 'react';
import OSD from 'openseadragon';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Minus, Plus, RotateCcw, Scan } from 'lucide-react';
import { type Target, tiles } from './adams';
import sheet from './adams-sheet.json';

const { width, height, size, overlap } = sheet;
const midline = height / width / 2;

function frame(view: OSD.Viewer, target: Target) {
  const vp = view.viewport;
  const box = target.width;
  const tall = box * 0.57;
  vp.fitBoundsWithConstraints(vp.imageToViewportRectangle(target.x - box/2, target.y - tall/2, box, tall), true);
  view.clearOverlays();
  if (target.highlight) {
    const mark = document.createElement('div');
    mark.className = 'adams-mark';
    view.addOverlay(mark, vp.imageToViewportRectangle(...target.highlight));
  }
}

type Props = { target: Target; previous?: Target; next?: Target; jump: (target: Target) => void };
export default function AdamsPlate({ target, previous, next, jump }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const viewer = useRef<OSD.Viewer | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [ready, setReady] = useState(false);
  const onOpen = useEffectEvent((v: OSD.Viewer) => frame(v, target));
  useEffect(() => {
    const v = OSD({
      element: host.current!, showNavigationControl: false, drawer: 'canvas', maxImageCacheCount: 42,
      visibilityRatio: 1, constrainDuringPan: true, maxZoomPixelRatio: 4, minZoomImageRatio: 1,
      imageLoaderLimit: 5, preserveImageSizeOnResize: true, tileRetryMax: 1, tileRetryDelay: 400,
      animationTime: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.32,
      blendTime: 0, gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true },
    });
    viewer.current = v;
    v.canvas.setAttribute('role', 'region');
    v.canvas.setAttribute('aria-label', '1881 chart. Pan with the arrow keys and zoom with plus or minus.');
    const position = () => {
      if (!slider.current || !indicator.current || !v.world.getItemCount()) return;
      const bounds = v.viewport.getBounds(true);
      slider.current.value = String(Math.round(bounds.getCenter().x * width));
      const box = indicator.current.style;
      box.left = bounds.x * 100 + '%';
      box.top = bounds.y * 100 * width / height + '%';
      box.width = bounds.width * 100 + '%';
      box.height = bounds.height * 100 * width / height + '%';
    };
    v.addHandler('open', () => { onOpen(v); position(); });
    v.addHandler('update-viewport', position);
    v.addOnceHandler('tile-drawn', () => setReady(true));
    v.addHandler('tile-load-failed', () => setFailed(true));
    v.addHandler('open-failed', () => setFailed(true));
    v.open({ tileSource: new OSD.DziTileSource({ width, height, tileSize: size, tileOverlap: overlap, tilesUrl: tiles, fileFormat: 'jpeg' }) });
    return () => { viewer.current = null; v.destroy(); };
  }, [retry]);
  useEffect(() => {
    const v = viewer.current;
    if (v?.world.getItemCount()) frame(v, target);
  }, [target]);

  function zoom(factor: number) {
    const vp = viewer.current?.viewport;
    if (vp) vp.zoomBy(factor).applyConstraints();
  }
  function toggle() {
    const d = dialog.current!;
    d.close();
    if (expanded) d.show();
    else d.showModal();
    setExpanded(!expanded);
    d.querySelector<HTMLButtonElement>('.adams-expand')?.focus({ preventScroll: true });
  }
  function move(x: number) {
    const vp = viewer.current?.viewport;
    if (!vp) return;
    if (vp.getZoom() < 4) vp.zoomTo(8, undefined, true);
    vp.panTo(new OSD.Point(x/width, vp.getCenter().y || midline), true).applyConstraints(true);
  }

  return <dialog ref={dialog} open className="adams-sheet" aria-label="Explore Adams’ chart"
    onCancel={e => { e.preventDefault(); if (expanded) toggle(); }}>
    <div className="adams-toolbar">
      <button type="button" aria-label="Previous chart stop" disabled={!previous} onClick={() => previous && jump(previous)}><ChevronLeft /></button>
      <button type="button" aria-label="Next chart stop" disabled={!next} onClick={() => next && jump(next)}><ChevronRight /></button>
      <span />
      <button type="button" aria-label="Zoom out" onClick={() => zoom(1/1.65)}><Minus /></button>
      <button type="button" aria-label="Zoom in" onClick={() => zoom(1.65)}><Plus /></button>
      <button type="button" aria-label="Show entire chart" title="Show entire chart" onClick={() => viewer.current?.viewport.goHome(true)}><Scan /></button>
      <button type="button" aria-label="Return to selected location" title="Return to selected location" onClick={() => viewer.current && frame(viewer.current, target)}><RotateCcw /></button>
      <button type="button" className="adams-expand" aria-label={expanded ? 'Exit full screen' : 'Full screen'} onClick={toggle}>
        {expanded ? <Minimize2 /> : <Maximize2 />}
      </button>
    </div>
    <div className="adams-viewport">
      <div className="adams-image" ref={host} />
      {!ready && !failed && <span className="adams-loading" role="status">Opening chart…</span>}
      {failed && <div className="adams-warning" role="status">
        Some detail is unavailable. Reconnect to load it.
        <button type="button" className="btn small" onClick={() => { setFailed(false); setReady(false); setRetry(n => n+1); }}>Retry</button>
      </div>}
    </div>
    <div className="adams-strip">
      <img alt="" src={tiles + '9/0_0.jpeg'} />
      <span ref={indicator} />
      <input aria-label="Move along the original chart" type="range" min={0} max={width} step="1" ref={slider}
        onInput={e => move(e.currentTarget.valueAsNumber)}
        onKeyDown={e => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          move(e.currentTarget.valueAsNumber + (e.key === 'ArrowRight' ? 450 : -450));
        }} />
    </div>
    {expanded && <strong className="adams-expanded-title">{target.title}</strong>}
  </dialog>;
}
