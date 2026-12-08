// One place on the reader to choose what you read: the Bible (KJV, the Cambridge edition or the AV 1611)
// and the notes the study panel shows beside it. Switching works the way other Bible apps switch
// translations: one tap, and the chapter you are on stays open.
import { Fragment, useEffect, useState } from 'react';
import { Check, Minus } from 'lucide-react';
import { EDITIONS, editionById, type EditionId } from '@sb/shared';
import { fmtBytes } from '../lib/api';
import { getManifest, usePackState, type PackInfo } from '../lib/library';
import { MARGIN_SOURCE, NOTE_KINDS, pickable, useNotesSources } from '../lib/notes';
import { setPrefs, usePrefs } from '../lib/prefs';
import { Seg } from './ui';
import { Link } from 'react-router';

export function BiblePicker({ onDone }: { onDone: () => void }) {
  const prefs = usePrefs();
  const packs = usePackState();
  const sources = useNotesSources();
  const [manifest, setManifest] = useState<PackInfo[] | null>(null);
  useEffect(() => {
    void getManifest().then(setManifest).catch(() => setManifest([]));
  }, []);
  const edition = editionById(prefs.edition);
  const info = manifest?.find((p) => p.id === edition.pack);
  const state = packs[edition.pack];
  const pct = state?.progress ? Math.round((state.progress.loaded / state.progress.total) * 100) : 0;
  const groups: { label: string; items: (typeof MARGIN_SOURCE | NonNullable<typeof sources>[number])[] }[] = [
    { label: '', items: [MARGIN_SOURCE] },
    ...NOTE_KINDS.map(({ kind, label }) => ({ label, items: pickable(sources, prefs.shownNoteSets).filter((s) => s.kind === kind) })).filter((g) => g.items.length),
  ];
  const noteId = pickable(sources, prefs.shownNoteSets).some((s) => s.id === prefs.notesSource) ? prefs.notesSource : MARGIN_SOURCE.id;

  let status: string;
  if (edition.id === 'kjv' || state?.status === 'ready') status = 'On this device';
  else if (state?.status === 'downloading') status = `Downloading, ${pct}%`;
  else if (manifest && !info) status = 'Not on this server yet. An admin can add it by updating Study Buddy.';
  else status = info ? `Downloads once (${fmtBytes(info.bytes)}), then works offline` : '';

  const feature = (on: boolean, label: string) => (
    <li className={on ? 'on' : 'off'}>{on ? <Check aria-hidden /> : <Minus aria-hidden />}<span>{label}{on ? '' : ': not in this edition'}</span></li>
  );

  return (
    <div className="stack bible-picker">
      <section className="stack tight" aria-labelledby="bp-bible">
        <h3 id="bp-bible" className="picker-h">Bible</h3>
        <Seg<EditionId> label="Bible" value={edition.id} onChange={(id) => setPrefs({ edition: id })} items={EDITIONS.map((e) => ({ id: e.id, label: e.short }))} />
        <div className="edition-card" aria-live="polite">
          <div className="row between wrap" style={{ alignItems: 'baseline' }}>
            <strong>{edition.name}</strong>
            <span className="tiny quiet">{edition.year}</span>
          </div>
          <p className="small" style={{ margin: '4px 0 8px' }}>{edition.description}</p>
          <ul className="features">
            {feature(edition.italics, 'Supplied words in italics')}
            {feature(edition.strongs, 'Word meanings (Strong’s)')}
            {feature(edition.marginMarks, 'Margin note marks in the text')}
            {feature(edition.redLetters, 'Words of Christ in red')}
            {edition.apocrypha && <li className="warn"><span aria-hidden>!</span><span>Includes the Apocrypha, clearly marked as not Scripture</span></li>}
          </ul>
          {state?.status === 'downloading' && (
            <div className="progress mt" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${edition.name} download`}><i style={{ width: `${pct}%` }} /></div>
          )}
          <p className="tiny quiet" style={{ margin: '8px 0 0' }}>{status}</p>
        </div>
        <p className="tiny quiet">Your highlights, notes and bookmarks stay on the same verses whichever Bible you read. Search, studies and quotes use the KJV.</p>
      </section>

      <CompareChoice />

      <section className="stack tight" aria-labelledby="bp-notes">
        <h3 id="bp-notes" className="picker-h">Notes beside the text</h3>
        <div className="choice-list" role="radiogroup" aria-labelledby="bp-notes">
          {groups.map(({ label, items }) => (
            <Fragment key={label}>
              {label && <p className="picker-sub" aria-hidden>{label}</p>}
              {items.map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={noteId === s.id} className="choice" onClick={() => setPrefs({ notesSource: s.id })}>
                  <span className="dot" aria-hidden />
                  <span className="grow">
                    <strong>{s.name}</strong>
                    {'coverage' in s && s.coverage && <span className="badge">{s.coverage}</span>}
                    {'author' in s && <span className="source-by">{s.author}, <cite>{s.work}</cite></span>}
                    <span className="tiny quiet block">{s.description}</span>
                    {'caution' in s && s.caution && <span className="tiny block source-caution-line"><span aria-hidden>! </span>{s.caution}</span>}
                  </span>
                </button>
              ))}
            </Fragment>
          ))}
        </div>
        <p className="tiny quiet">They open in the study panel, under Reference. Every note shows who wrote it and where it came from.</p>
        {(sources ?? []).some((s) => s.optIn && !(prefs.shownNoteSets ?? []).includes(s.id)) && (
          <p className="tiny quiet">Some sets are hidden because they sometimes question the King James Bible. You can turn them on in <Link to="/settings?tab=offline" onClick={onDone}>Settings, Offline</Link>.</p>
        )}
      </section>
      <button className="btn primary block" onClick={onDone}>Done</button>
    </div>
  );
}

/** Compare: a second Bible shown beside the first, verse by verse. Always two at a time, so it stays readable however many Bibles the server has. */
function CompareChoice() {
  const prefs = usePrefs();
  const others = EDITIONS.filter((e) => e.id !== prefs.edition);
  const value = others.some((e) => e.id === prefs.compare) ? prefs.compare : '';
  return (
    <section className="stack tight" aria-labelledby="bp-compare">
      <h3 id="bp-compare" className="picker-h">Compare with</h3>
      <Seg<string> label="Compare with" value={value} onChange={(id) => setPrefs({ compare: id })} items={[{ id: '', label: 'Off' }, ...others.map((e) => ({ id: e.id, label: e.short }))]} />
      <p className="tiny quiet">{value ? `Each verse shows in the ${editionById(prefs.edition).short} and the ${editionById(value).short}, with the words that differ marked.` : 'Show a second Bible under each verse, with the words that differ marked.'}</p>
    </section>
  );
}
