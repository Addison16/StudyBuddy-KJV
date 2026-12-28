import { CalendarDays, Hourglass, Info } from 'lucide-react';
import { Link } from 'react-router';
import { fmtYear, type Book, type TimelineEvent } from '@sb/shared';
import type { ChapterDate } from '../lib/chapterDates';
import { Sheet } from './ui';

export function ChapterDateButton({ date, onClick }: { date: ChapterDate | null; onClick: () => void }) {
  return (
    <button type="button" className="chapter-date" aria-haspopup="dialog" onClick={onClick}>
      <CalendarDays size={15} aria-hidden />
      {date?.label ?? 'Date uncertain'}
      <Info size={14} aria-hidden />
      <span className="sr-only"> · About this chapter date</span>
    </button>
  );
}

// Retain the chapter's original timeline link. A specific event can have a more
// precise year than the chapter as a whole, e.g. the birth of Jesus in Luke 2.
export function ChapterEvent({ event, date }: { event: TimelineEvent; date: ChapterDate | null }) {
  const showYear = date && (date.from !== event.year || date.to !== event.year);
  return (
    <p className="small on-timeline">
      <Hourglass size={14} aria-hidden />
      <Link to={`/timeline?v=${event.v}`}>{event.title}{showYear && `, ${fmtYear(event.year)}`}</Link>
      <span className="quiet"> (Ussher)</span>
    </p>
  );
}

export function ChapterDateSheet({ open, onClose, date, book, ch, event }: {
  open: boolean; onClose: () => void; date: ChapterDate | null; book: Book; ch: number; event?: TimelineEvent;
}) {
  const chapter = `${book.id === 'PSA' ? 'Psalm' : book.name} ${ch}`;
  return (
    <Sheet open={open} title={`${chapter} · Chapter date`} onClose={onClose}>
      <div className="stack">
        <div className="note-box">
          <strong>{date?.label ?? 'Date uncertain'}</strong>
          <p>{date?.note ?? (book.id === '1CH'
            ? 'These genealogies span many generations. A single year would be misleading.'
            : 'The available notes do not give a reliable year for this passage.')}</p>
        </div>
        {date && <p>
          {date.scope ? 'Based on ' : 'Study Buddy groups related events using '}<cite>{date.source}</cite>.
          {' '}These traditional estimates are study notes. Other chronologies can differ.
        </p>}
        {event
          ? <Link to={`/timeline?v=${event.v}`}>{event.title} · {fmtYear(event.year)} on the timeline</Link>
          : <Link to="/timeline?view=bible">Explore the Bible timeline</Link>}
        <p className="small quiet">You can hide chapter dates under Aa → Reading appearance.</p>
      </div>
    </Sheet>
  );
}
