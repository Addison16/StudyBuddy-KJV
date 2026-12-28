import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import sheet from './adams-sheet.json';
import { tiles } from './adams';

export function tilePaths() {
  const urls: string[] = [];
  const top = Math.ceil(Math.log2(Math.max(sheet.width, sheet.height)));
  for (let z = 0; z <= top; z++) {
    const span = sheet.size * 2 ** (top - z);
    for (let y = 0; y < Math.ceil(sheet.height / span); y++)
      for (let x = 0; x < Math.ceil(sheet.width / span); x++) urls.push(tiles + z + '/' + x + '_' + y + '.jpeg');
  }
  return urls;
}

const paths = tilePaths();
const available = () => 'caches' in window && navigator.serviceWorker?.controller;
async function missing(cache: Cache) {
  const kept = new Set((await cache.keys()).map(request => new URL(request.url).pathname));
  return paths.filter(p => !kept.has(p));
}

// Share the Workbox cache so visiting a section also counts towards a full download.
export default function AdamsOffline() {
  const [left, setLeft] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const current = useRef<AbortController | null>(null);
  useEffect(() => {
    if (available()) void caches.open('sb-adams').then(missing).then(list => setLeft(list.length)).catch(() => setError(true));
    return () => { current.current?.abort(); current.current = null; };
  }, []);
  async function save() {
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError(false);
    try {
      const cache = await caches.open('sb-adams');
      const queue = await missing(cache);
      let count = queue.length;
      setLeft(count);
      const worker = async () => {
        while (queue.length && !controller.signal.aborted) {
          const url = queue.shift()!;
          const response = await fetch(url, { signal: controller.signal });
          if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/jpeg')) throw Error('Tile missing');
          await cache.put(url, response);
          setLeft(--count);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      if (!controller.signal.aborted && (await missing(cache)).length) throw Error('Incomplete download');
    } catch {
      if (!controller.signal.aborted) { setError(true); controller.abort(); }
    } finally {
      if (current.current === controller) { current.current = null; setBusy(false); }
    }
  }
  if (!available()) return <p className="small quiet">For offline storage, open the app over HTTPS after it finishes updating.</p>;
  return <div className="adams-save small">
    {left === 0 && !busy && !error ? <strong role="status">Entire chart saved for offline reading</strong> :
      <button className="btn small" type="button" onClick={() => busy ? current.current?.abort() : void save()}>
        {!busy && <Download size={16} />} {busy ? 'Pause download' : 'Keep entire chart offline'}
      </button>}
    {busy ? <progress aria-label="Chart downloaded" max={paths.length} value={paths.length - (left ?? paths.length)} /> :
      error ? <span role="status">Couldn’t finish. Check your connection and device storage, then resume.</span> :
      left !== 0 && <span>About 110 MB total. You can pause and resume.</span>}
  </div>;
}
