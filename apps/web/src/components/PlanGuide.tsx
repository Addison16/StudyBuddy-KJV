import { useEffect } from 'react';
import { Link } from 'react-router';
import { parseRef, readerPath } from '@sb/shared';
import { planTicked } from '../lib/game';
import { useContent } from '../lib/library';
import { getRecord, patchRecord, useRecord } from '../lib/sync';
import { toast } from './ui';

export function readingLink(id: string, day: number, part: number, reference: string) {
  const passage = parseRef(reference);
  if (!passage) return '/me/plans';
  const path = readerPath(passage);
  return `${path}${path.includes('?') ? '&' : '?'}plan=${encodeURIComponent(id)}&day=${day}&part=${part}`;
}

export type Plan = { done: number[]; skipped?: number[]; day?: number; part?: number };

export function planPosition(plan: { days: string[][] }, record: Plan) {
  const saved = record.day ?? -1;
  const day = plan.days[saved] && !record.done.includes(saved) ? saved
    : plan.days.findIndex((_, i) => !record.done.includes(i));
  const part = day === saved && plan.days[day]?.[record.part ?? 0] ? (record.part ?? 0) : 0;
  return { day, part };
}

export function usePlanReading(query: URLSearchParams, chapter: number) {
  const id = query.get('plan') ?? '';
  const day = Number(query.get('day'));
  const part = Number(query.get('part'));
  const plan = useContent()?.plans.find(p => p.id === id);
  const record = useRecord<Plan>('plans', id || undefined);
  const refs = plan?.days[day];
  const current = refs?.[part] && parseRef(refs[part]);
  const valid = !!current && current.start > chapter && current.start < chapter + 1000;
  const active = !!record && valid && !record.done.includes(day);
  useEffect(() => {
    if (!active) return;
    let canceled = false;
    void getRecord<Plan>('plans', id).then(latest => {
      if (!canceled && latest && !latest.done.includes(day) && (latest.day !== day || latest.part !== part))
        return patchRecord('plans', id, { day, part });
    }).catch(() => toast('Could not save this reading position.'));
    return () => { canceled = true; };
  }, [active, id, day, part]);
  if (!valid || !record || !plan || !refs) return null;
  const path = (i: number) => refs[i] ? readingLink(id, day, i, refs[i]) : undefined;
  return { id, day, part, plan, refs, record, prevPath: path(part - 1), nextPath: path(part + 1) };
}

export function PlanGuide({ reading }: { reading: NonNullable<ReturnType<typeof usePlanReading>> }) {
  const { id, day, part, plan, refs, record, nextPath } = reading;
  const complete = record.done.includes(day);
  const next = planPosition(plan, record);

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
      await planTicked(id, days.length, plan.days.length);
    }
  }
  return <section id="plan-guide" className="card stack mt">
    <strong>{plan.name} · Day {day + 1}</strong>
    <div className="row wrap">{refs.map((ref, i) =>
      <Link key={i} className={i === part ? 'chip on' : 'chip'} aria-current={i === part ? 'step' : undefined}
        to={readingLink(id, day, i, ref)}>{ref}</Link>)}</div>
    {nextPath ? <Link className="btn primary" to={nextPath}>Next reading · {refs[part + 1]}</Link>
      : <button className="btn" onClick={() => void mark(!complete)}>{complete ? 'Day finished · Undo' : 'Finish day'}</button>}
    {complete && next.day >= 0 && <Link className="btn primary" to={readingLink(id, next.day, next.part, plan.days[next.day][next.part])}>
      Day {next.day + 1} · {plan.days[next.day][next.part]}
    </Link>}
    <Link to="/me/plans">Reading plans</Link>
  </section>;
}
