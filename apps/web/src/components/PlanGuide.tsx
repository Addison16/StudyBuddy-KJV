import { Link } from 'react-router';
import { parseRef, readerPath } from '@sb/shared';
import { planTicked } from '../lib/game';
import { useContent } from '../lib/library';
import { getRecord, patchRecord, useRecord } from '../lib/sync';
import { toast } from './ui';

export function readingLink(id: string, day: number, part: number, reference: string) {
  const passage = parseRef(reference);
  return passage ? `${readerPath(passage.start)}?plan=${encodeURIComponent(id)}&day=${day}&part=${part}` : '/me/plans';
}

type Plan = { done: number[]; skipped?: number[] };

export function PlanGuide({ query, chapter }: { query: URLSearchParams; chapter: number }) {
  const id = query.get('plan')!;
  const day = Number(query.get('day'));
  const part = Number(query.get('part'));
  const plan = useContent()?.plans.find(p => p.id === id);
  const record = useRecord<Plan>('plans', id);
  const refs = plan?.days[day];
  const current = refs?.[part] && parseRef(refs[part]);
  if (!record || !plan || !refs || !current || current.start <= chapter || current.start >= chapter + 1000) return null;
  const complete = record.done.includes(day);
  const next = refs[part + 1];

  async function mark(done: boolean) {
    const latest = await getRecord<Plan>('plans', id);
    if (!latest) return;
    const days = latest.done.filter(n => n !== day);
    const skipped = (latest.skipped ?? []).filter(n => n !== day);
    if (done) days.push(day);
    else skipped.push(day);
    await patchRecord('plans', id, { done: days, skipped });
    if (done) {
      toast('Day finished.', { label: 'Undo', run: () => void mark(false) });
      await planTicked(id, days.length, plan!.days.length);
    }
  }
  return <section className="card stack mt">
    <strong>{plan.name} · Day {day + 1}</strong>
    <div className="row wrap">{refs.map((ref, i) =>
      <Link key={i} className={i === part ? 'chip on' : 'chip'} aria-current={i === part ? 'step' : undefined}
        to={readingLink(id, day, i, ref)}>{ref}</Link>)}</div>
    {next ? <Link className="btn primary" to={readingLink(id, day, part + 1, next)}>Next reading · {next}</Link>
      : <button className="btn" onClick={() => void mark(!complete)}>{complete ? 'Day finished · Undo' : 'Finish day'}</button>}
    <Link to="/me/plans">Reading plans</Link>
  </section>;
}
