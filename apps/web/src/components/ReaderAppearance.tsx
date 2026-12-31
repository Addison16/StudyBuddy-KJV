import { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, ChevronDown, ChevronLeft, ChevronRight, Columns2, Rows2, BookOpen, SquareSplitHorizontal, Languages, Globe } from 'lucide-react';
import { editionById, type Book, type Edition, type InterlinearPack } from '@sb/shared';
import { useEditionOptions } from '../lib/readerText';
import { loadPack, plainError } from '../lib/library';
import { setPrefs, usePrefs, type Prefs } from '../lib/prefs';
import { Seg } from './ui';

const designs = [
  ['classic', 'Classic', 'Paper and ink'],
  ['nightfall', 'Nightfall', 'Blue and gold'],
  ['olive', 'Olive Press', 'Botanical print'],
  ['daybreak', 'Daybreak', 'Sunrise cards'],
] as const;

export function DesignPicker() {
  const p = usePrefs();
  return <div className="design-picker" role="group" aria-label="App design">
    {designs.map(([id, label, description]) => (
      <button key={id} type="button" className={`design-option preview-${id}`} aria-pressed={p.design === id}
        onClick={() => setPrefs({ design: id })}>
        <span className="design-sample" aria-hidden>Aa{p.design === id && <Check size={18} />}</span>
        <strong>{label}</strong><small>{description}</small>
      </button>
    ))}
  </div>;
}

const effects = [
  ['animateChapters', 'Chapter and text changes'],
  ['animatePanels', 'Menus, panels and toolbars'],
  ['animateVerses', 'Verse highlights'],
  ['animateControls', 'Buttons and switches'],
  ['animateArtwork', 'Banner artwork'],
] as const;

function Toggle({ id, label, disabled }: { id: (typeof effects)[number][0] | 'motion' | 'artwork' | 'chapterDates' | 'glosses' | 'transliteration'; label: string; disabled?: boolean }) {
  const p = usePrefs();
  return <label className="setting">
    <span className="label grow">{label}</span>
    <input className="switch" type="checkbox" disabled={disabled} checked={p[id]} onChange={e => setPrefs({ [id]: e.target.checked })} />
  </label>;
}

export function CompareLayout() {
  const p = usePrefs();
  return <Seg label="Comparison layout" value={p.compareLayout} onChange={compareLayout => setPrefs({ compareLayout })}
    items={[{ id: 'auto', label: 'Auto' }, { id: 'columns', label: 'Columns' }, { id: 'stacked', label: 'Stacked' }]} />;
}

export function ReaderAppearance() {
  const p = usePrefs();
  const { editions } = useEditionOptions();
  return <div className="appearance stack">
    <section className="stack tight">
      <h2>App design</h2>
      <p className="hint">The same design follows you from Home to the Bible, studies and chat.</p>
      <DesignPicker />
      <div className="setting">
        <div className="grow"><div className="label">Colors</div><div className="hint">Auto follows this device’s light and dark settings.</div></div>
        <Seg label="Colors" value={p.tone} onChange={tone => setPrefs({ tone })}
          items={[{ id: 'original', label: 'Original' }, { id: 'system', label: 'Auto' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }]} />
      </div>
      <Toggle id="artwork" label="Show banner artwork and study covers" />
      <Toggle id="chapterDates" label="Show estimated chapter dates" />
      <div className="setting">
        <span className="label grow">Line spacing</span>
        <Seg label="Line spacing" value={p.spacing} onChange={spacing => setPrefs({ spacing })}
          items={[{ id: 'compact', label: 'Close' }, { id: 'normal', label: 'Normal' }, { id: 'roomy', label: 'Roomy' }]} />
      </div>
      <label className="setting">
        <span className="label grow">Text size · {p.textSize} px</span>
        <input type="range" min={14} max={32} value={p.textSize} onChange={e => setPrefs({ textSize: Number(e.target.value) })} />
      </label>
      <label className="setting">
        <span className="label grow">Typeface</span>
        <select className="select" value={p.font} onChange={e => setPrefs({ font: e.target.value as Prefs['font'] })}>
          <option value="literata">Literata</option><option value="atkinson">Atkinson Hyperlegible</option><option value="garamond">EB Garamond</option>
        </select>
      </label>
      <p className="scripture card"><sup className="vnum">1</sup>The <span className="nd">Lord</span> is my shepherd; I shall not want. <sup className="vnum">2</sup>He maketh me to lie down in green pastures: he leadeth me beside the still waters.</p>
    </section>
    <section>
      <h2>Parallel reading</h2>
      <label className="setting">
        <span className="label grow">Compare with</span>
        <select className="select" value={p.preferredCompare} onChange={e => setPrefs({
          preferredCompare: e.target.value,
          ...(p.compare ? { compare: e.target.value === p.edition ? '' : e.target.value } : {}),
        })}>
          <option value="interlinear">Hebrew / Greek interlinear</option>
          {editions.filter(e => e.id !== p.edition).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          {p.preferredCompare === p.edition && <option value={p.edition} disabled>Choose another Bible</option>}
        </select>
      </label>
      <div className="setting"><span className="label grow">Layout</span><CompareLayout /></div>
      <Toggle id="glosses" label="English meanings beneath words" />
      <Toggle id="transliteration" label="Transliteration in Latin letters" />
      <p className="hint">Open Compare in any chapter. The interlinear follows the passage from Hebrew and Aramaic to Greek. Each testament downloads the first time you open it.</p>
    </section>
    <section>
      <h2>Animations</h2>
      <Toggle id="motion" label="Enable animations" />
      <p className="hint">Reduced motion on your device always takes priority.</p>
      <fieldset disabled={!p.motion}>
        <div className="setting"><span className="label grow">Speed</span>
          <Seg label="Animation speed" value={p.speed} onChange={speed => setPrefs({ speed })}
            items={[{ id: 'slow', label: 'Slow' }, { id: 'normal', label: 'Normal' }, { id: 'fast', label: 'Fast' }]} />
        </div>
        {effects.map(([id, label]) => <Toggle key={id} id={id} label={label} />)}
      </fieldset>
    </section>
  </div>;
}

export function ChapterBanner({ book, ch, pick, go }: { book: Book; ch: number; pick: () => void; go: (dir: -1 | 1) => void }) {
  const p = usePrefs();
  if (p.design === 'classic' || !p.artwork) return null;
  return <header key={`${book.id}-${ch}-${p.design}`} className="chapter-banner design-banner no-print">
    <div>
      <span>{book.t === 'OT' ? 'Old' : 'New'} Testament</span>
      <h1><button onClick={pick}>{book.id === 'PSA' ? 'Psalm' : book.name} {ch}<ChevronDown aria-hidden /></button></h1>
    </div>
    <div className="banner-nav">
      <button className="icon-btn" aria-label="Go back one chapter" disabled={book.n === 1 && ch === 1} onClick={() => go(-1)}><ChevronLeft /></button>
      <button className="icon-btn" aria-label="Go forward one chapter" disabled={book.n === 66 && ch === book.chapters} onClick={() => go(1)}><ChevronRight /></button>
    </div>
  </header>;
}

export function useInterlinear(testament?: Book['t']) {
  const [result, setResult] = useState<{ testament: Book['t']; data?: InterlinearPack; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!testament) { setResult(undefined); return; }
    let active = true;
    setResult(undefined);
    loadPack<InterlinearPack>(testament === 'OT' ? 'interlinear-ot' : 'interlinear-nt').then(
      data => { if (active) setResult({ testament, data }); },
      err => { if (active) setResult({ testament, error: plainError(err) }); },
    );
    return () => { active = false; };
  }, [testament, attempt]);
  return { ...(result?.testament === testament ? result : {}), retry: () => setAttempt(i => i + 1) };
}

export function ParallelBar({ first, book, onOnline }: { first: Edition; book: Book; onOnline: () => void }) {
  const p = usePrefs();
  const { editions } = useEditionOptions();
  const parallel = !!p.compare && p.compare !== first.id;
  const original = p.compare === 'interlinear';
  const short = book.t === 'OT' ? 'Hebrew' : 'Greek';
  const alt = first.id === 'kjv' ? 'ylt' : 'kjv';
  const preferred = p.preferredCompare !== first.id &&
    (p.preferredCompare === 'interlinear' || editions.some(e => e.id === p.preferredCompare)) ? p.preferredCompare : alt;
  const choices = (b: boolean) => {
    const id = b ? p.compare : first.id;
    return <label className="parallel-choice">
      <span aria-hidden>{id === 'interlinear' ? short : editionById(id).short}</span><ChevronDown aria-hidden size={16} />
      <select aria-label={b ? 'Second text' : 'First Bible'} value={id} onChange={e => {
        const value = e.target.value;
        setPrefs(b ? { compare: value, preferredCompare: value } : { edition: value });
      }}>
        {b && <option value="interlinear">{short} interlinear</option>}
        {editions.filter(e => e.id !== (b ? first.id : p.compare)).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
    </label>;
  };
  const flip = original && p.originalFirst;
  return <div className="parallel-bar no-print">
    <div role="group" aria-label="Reading mode" className="read-switch">
      <button aria-label="Read one text" aria-pressed={!parallel} onClick={() => setPrefs({ compare: '' })}><BookOpen />Read</button>
      <button aria-label="Compare texts" aria-pressed={parallel} onClick={() => { if (!parallel) setPrefs({ compare: preferred }); }}><SquareSplitHorizontal />Compare</button>
    </div>
    {parallel && <>
      <div className="parallel-pair">
        {choices(flip)}
        <button className="icon-btn" aria-label="Swap texts" onClick={() => setPrefs(original ? { originalFirst: !p.originalFirst } :
          { edition: p.compare, compare: first.id, preferredCompare: first.id })}><ArrowLeftRight /></button>
        {choices(!flip)}
      </div>
      <div className="parallel-views">
        <button className="icon-btn" aria-label="Side by side" aria-pressed={p.compareLayout === 'columns'} onClick={() => setPrefs({ compareLayout: 'columns' })}><Columns2 /></button>
        <button className="icon-btn" aria-label="Stack verses" aria-pressed={p.compareLayout === 'stacked'} onClick={() => setPrefs({ compareLayout: 'stacked' })}><Rows2 /></button>
      </div>
    </>}
    <button type="button" className="parallel-link web-link" aria-label="Compare online Bibles" onClick={onOnline}><Globe aria-hidden />Online</button>
    {!original && <button type="button" className="parallel-link original-link" onClick={() => setPrefs({ compare: 'interlinear', preferredCompare: 'interlinear' })}>
      <Languages aria-hidden />{short}<span> interlinear</span>
    </button>}
  </div>;
}
