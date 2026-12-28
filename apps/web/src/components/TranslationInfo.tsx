import { useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, CalendarDays, ExternalLink, Info, Languages, Users } from 'lucide-react';
import { editionById, type EditionId } from '@sb/shared';
import { historyTitle, translationHistory, type HistoryId } from '../lib/translationHistory';
import { Sheet } from './ui';
import '../styles/translation-info.css';

export function TranslationOptions({ first, second }: { first: EditionId; second?: EditionId }) {
  return <div className="translation-options">
    <TranslationInfo id={first} short={editionById(first).short} />
    {second && <TranslationInfo id={second} short={editionById(second).short} />}
  </div>;
}

/** A sibling of the edition choice. Opening its history must never choose or fetch a Bible. */
export function TranslationInfo({ id, short }: { id: HistoryId; short?: string }) {
  const [open, setOpen] = useState(false);
  const title = historyTitle(id);
  const label = short ? `About ${short} · ${title}` : `About ${title}`;
  const history = translationHistory[id];
  return <>
    <button type="button" className={short ? 'btn small translation-about' : 'icon-btn translation-info'}
      aria-label={label} title={label} aria-haspopup="dialog" onClick={event => {
        // Safari may leave focus on the last input when a button is tapped.
        event.currentTarget.focus({ preventScroll: true });
        setOpen(true);
      }}>
      <Info aria-hidden />{short && 'About ' + short}
    </button>
    {open && createPortal(
      <Sheet open center title="Translation history" label={'Translation history · ' + title} onClose={() => setOpen(false)}>
        <article className="translation-history">
          <header>
            <h3>{title}</h3>
            <div><CalendarDays aria-hidden />{history.dates}</div>
          </header>
          <dl>
            <dt><Users aria-hidden />Who worked on it</dt>
            <dd>{history.who}</dd>
            <dt><Languages aria-hidden />Source texts</dt>
            <dd>{history.from}</dd>
            <dt><BookOpen aria-hidden />Why it was made</dt>
            <dd>{history.why}</dd>
          </dl>
          <aside><h4>What to look for</h4>{history.notice}</aside>
          <footer>
            <h4>Sources</h4>
            {history.sources.map(([name, url]) => <a key={url} href={url} target="_blank" rel="noreferrer">
              <span>{name}</span><ExternalLink aria-hidden />
            </a>)}
          </footer>
        </article>
      </Sheet>, document.body)}
  </>;
}
