// The Bible timeline: the great events of Scripture in order, dated by Archbishop James Ussher's
// Annals of the World, grouped by his seven ages of the world. ?v=<verse id> scrolls to that event.
import { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ageOf, fmtYear, readerPath, type TimelineEvent } from '@sb/shared';
import { Lines, useTitle } from '../components/ui';
import { useTimeline } from '../lib/timeline';
import { useBible, verseTextOf } from '../lib/library';

export function TimelinePage() {
  useTitle('Bible timeline');
  const { timeline, failed } = useTimeline();
  const { bible } = useBible();
  const [params] = useSearchParams();
  const focus = Number(params.get('v')) || 0;

  const groups = useMemo(() => {
    if (!timeline) return [];
    const out: { age: (typeof timeline.ages)[number]; events: TimelineEvent[] }[] = [];
    for (const e of timeline.events) {
      const age = ageOf(e.am);
      if (out.at(-1)?.age !== age) out.push({ age, events: [] });
      out.at(-1)!.events.push(e);
    }
    return out;
  }, [timeline]);

  useEffect(() => {
    if (!focus || !timeline) return;
    const el = document.getElementById(`ev-${focus}`);
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
  }, [focus, timeline]);

  return (
    <div className="page timeline-page">
      <h1>Bible timeline</h1>
      <p className="quiet">The great events of the Bible in order, with the dates Archbishop James Ussher gave them in his Annals of the World (1650). He counted the years from the creation, Anno Mundi, using the ages and reigns the Bible records.</p>
      {failed && !timeline && <p className="quiet">The timeline needs a connection the first time it opens. After that it works offline.</p>}
      {!timeline && !failed && <Lines n={8} />}
      {groups.map(({ age, events }) => (
        <section key={age.name} className="tl-age" aria-labelledby={`age-${age.am}`}>
          <h2 id={`age-${age.am}`}>{age.name} <span className="small quiet">{age.from}</span></h2>
          <ol className="tl-list">
            {events.map((e) => (
              <li key={e.v} id={`ev-${e.v}`} tabIndex={-1} className={`tl-event ${focus === e.v ? 'on' : ''}`}>
                <div className="tl-when">
                  <strong>{fmtYear(e.year)}</strong>
                  <span className="tiny quiet">AM {e.am}</span>
                </div>
                <div className="tl-what">
                  <h3>{e.title}</h3>
                  <Link className="tl-ref" state={{ lookup: true, fromStudy: true }} to={readerPath(e.v)}>{e.ref}</Link>
                  {bible && <p className="tl-text">{verseTextOf(bible, e.v)}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {timeline && (
        <p className="tiny quiet mt">
          {timeline.credit} AM is Anno Mundi, the year of the world. Ussher began each year in the autumn, so a date can differ by a year from other reckonings.
        </p>
      )}
    </div>
  );
}
