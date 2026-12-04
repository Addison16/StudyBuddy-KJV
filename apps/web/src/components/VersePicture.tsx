// Turns a verse into a picture to save or send: a few quiet backgrounds, three shapes and the app's own
// book fonts. Drawn on the device, so it works offline and nothing is uploaded.
import { useEffect, useRef, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { fitText } from '@sb/shared';
import { Seg, toast } from './ui';

type Look = { id: string; label: string; bg: [string, string]; ink: string; accent: string; grain: number };
const LOOKS: Look[] = [
  { id: 'paper', label: 'Paper', bg: ['#fbf8f1', '#efe7d6'], ink: '#2a2320', accent: '#7b2d26', grain: 0.05 },
  { id: 'parchment', label: 'Parchment', bg: ['#f3e8cf', '#dcc89c'], ink: '#33291f', accent: '#7b2d26', grain: 0.07 },
  { id: 'night', label: 'Night', bg: ['#1d2330', '#0e1117'], ink: '#ede6da', accent: '#e0b866', grain: 0.05 },
  { id: 'olive', label: 'Olive', bg: ['#5a6942', '#323d27'], ink: '#f5f0e2', accent: '#e8d59c', grain: 0.06 },
  { id: 'sea', label: 'Sea', bg: ['#33698a', '#16324a'], ink: '#f2f6f8', accent: '#cfe3ef', grain: 0.05 },
  { id: 'dawn', label: 'Dawn', bg: ['#f7dcbc', '#b9a3c9'], ink: '#2b2230', accent: '#6d2c44', grain: 0.04 },
];
const SHAPES = { square: { w: 1080, h: 1080, label: 'Square' }, story: { w: 1080, h: 1920, label: 'Tall' }, wide: { w: 1600, h: 900, label: 'Wide' } } as const;
type Shape = keyof typeof SHAPES;
const FONTS = { serif: { css: 'Literata', label: 'Literata', weight: 400 }, garamond: { css: 'EB Garamond', label: 'Garamond', weight: 400 }, plain: { css: 'Atkinson Hyperlegible Next', label: 'Plain', weight: 400 } } as const;
type Font = keyof typeof FONTS;
type Choice = { look: string; shape: Shape; font: Font };

const KEY = 'sb-picture';
function remembered(): Choice {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Choice | null;
    if (c && LOOKS.some((l) => l.id === c.look) && c.shape in SHAPES && c.font in FONTS) return c;
  } catch {
    // Use the defaults.
  }
  return { look: 'paper', shape: 'square', font: 'serif' };
}

let grainTile: HTMLCanvasElement | null = null;
function grain() {
  if (grainTile) return grainTile;
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d')!;
  const img = g.createImageData(160, 160);
  // A fixed pattern, so the same choices always make the same picture.
  let seed = 7;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const v = seed % 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return (grainTile = c);
}

/** Draws the picture; returns whether the whole text fitted. */
export function drawVerse(canvas: HTMLCanvasElement, text: string, ref: string, c: Choice): boolean {
  const { w, h } = SHAPES[c.shape];
  const look = LOOKS.find((l) => l.id === c.look) ?? LOOKS[0];
  const font = FONTS[c.font];
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, w * 0.35, h);
  bg.addColorStop(0, look.bg[0]);
  bg.addColorStop(1, look.bg[1]);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // A soft light from above, and a fine grain like paper.
  const glow = g.createRadialGradient(w * 0.5, h * 0.3, 0, w * 0.5, h * 0.3, Math.max(w, h) * 0.75);
  glow.addColorStop(0, 'rgba(255,255,255,0.18)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = look.grain;
  g.globalCompositeOperation = 'overlay';
  g.fillStyle = g.createPattern(grain(), 'repeat')!;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';

  const pad = Math.min(w, h) * 0.12;
  const refSize = Math.round(Math.min(w, h) * 0.034);
  const foot = refSize * 3.6;
  const box = { w: w - pad * 2, h: h - pad * 2 - foot };
  const measure = (s: string, size: number) => {
    g.font = `${font.weight} ${size}px "${font.css}", Georgia, serif`;
    return g.measureText(s).width;
  };
  const fit = fitText(text, box, measure, { max: Math.round(Math.min(w, h) * 0.085), min: Math.round(Math.min(w, h) * 0.026), leading: c.font === 'plain' ? 1.45 : 1.38 });
  const block = fit.lines.length * fit.lead;
  const top = pad + (box.h - block) / 2;
  g.fillStyle = look.ink;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = `${font.weight} ${fit.size}px "${font.css}", Georgia, serif`;
  fit.lines.forEach((line, i) => g.fillText(line, w / 2, top + i * fit.lead + fit.size * 0.95));

  const ruleY = top + block + refSize * 1.4;
  g.fillStyle = look.accent;
  g.fillRect(w / 2 - refSize * 1.2, ruleY, refSize * 2.4, Math.max(2, refSize * 0.08));
  g.font = `600 ${refSize}px "${FONTS.plain.css}", system-ui, sans-serif`;
  if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(refSize * 0.12)}px`;
  g.fillText(ref.toUpperCase(), w / 2, ruleY + refSize * 2.2);
  if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  return !fit.lines.at(-1)?.endsWith('…');
}

export function VersePicture({ text, refLabel }: { text: string; refLabel: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [choice, setChoice] = useState<Choice>(remembered);
  const [fits, setFits] = useState(true);
  const [ready, setReady] = useState(false);
  // What the canvas shows now. Saving waits until it shows the current choices, so a font still
  // loading can never give a blank or out-of-date picture.
  const want = JSON.stringify([text, refLabel, choice]);
  const [drawn, setDrawn] = useState('');
  const current = drawn === want;
  const set = (p: Partial<Choice>) => {
    const next = { ...choice, ...p };
    setChoice(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Not remembered on this device.
    }
  };

  useEffect(() => {
    let live = true;
    const f = FONTS[choice.font];
    Promise.all([document.fonts.load(`${f.weight} 40px "${f.css}"`, text), document.fonts.load(`600 40px "${FONTS.plain.css}"`, refLabel)])
      .catch(() => undefined)
      .then(() => {
        if (!live || !canvas.current) return;
        setFits(drawVerse(canvas.current, text, refLabel, choice));
        setReady(true);
        setDrawn(JSON.stringify([text, refLabel, choice]));
      });
    return () => {
      live = false;
    };
  }, [text, refLabel, choice]);

  const name = `${refLabel.replace(/[^\w]+/g, '-').replace(/-+$/, '')}.png`;
  const blob = () =>
    new Promise<Blob | null>((res) => {
      if (canvas.current) canvas.current.toBlob(res, 'image/png');
      else res(null);
    });
  async function save() {
    if (!current) return;
    const b = await blob();
    if (!b) return;
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Picture saved.');
  }
  const canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] });
  async function share() {
    if (!current) return;
    const b = await blob();
    if (!b) return;
    await navigator.share({ files: [new File([b], name, { type: 'image/png' })], title: refLabel }).catch(() => undefined);
  }

  return (
    <div className="verse-picture stack">
      <div className="vp-frame">
        <canvas ref={canvas} role="img" aria-label={`Picture of ${refLabel}: ${text}`} className={ready ? 'ready' : ''} />
      </div>
      {!fits && <p className="small quiet">This passage is too long to fit, so the picture ends with “…”. Pick fewer verses for the whole text.</p>}
      <div className="vp-looks" role="group" aria-label="Background">
        {LOOKS.map((l) => (
          <button
            key={l.id}
            className={`vp-look ${choice.look === l.id ? 'on' : ''}`}
            aria-pressed={choice.look === l.id}
            aria-label={l.label}
            title={l.label}
            style={{ background: `linear-gradient(160deg, ${l.bg[0]}, ${l.bg[1]})`, color: l.ink }}
            onClick={() => set({ look: l.id })}
          >
            Aa
          </button>
        ))}
      </div>
      <Seg label="Shape" value={choice.shape} onChange={(shape) => set({ shape })} items={(Object.keys(SHAPES) as Shape[]).map((id) => ({ id, label: SHAPES[id].label }))} />
      <Seg label="Lettering" value={choice.font} onChange={(font) => set({ font })} items={(Object.keys(FONTS) as Font[]).map((id) => ({ id, label: FONTS[id].label }))} />
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" disabled={!current} aria-busy={!current} onClick={() => void save()}><Download aria-hidden /> Save picture</button>
        {canShareFiles && <button className="btn ghost" disabled={!current} onClick={() => void share()}><Share2 aria-hidden /> Send</button>}
      </div>
    </div>
  );
}
