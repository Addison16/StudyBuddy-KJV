import { Link } from 'react-router';
import { ExternalLink } from 'lucide-react';
import { fmtYear, parseRef, readerPath } from '@sb/shared';

export function PassageLink({ reference }: { reference: string }) {
  const passage = parseRef(reference);
  if (!passage) return null;
  return <Link className="tl-ref" state={{ lookup: true }} to={readerPath(passage)}>{reference}</Link>;
}

export function AnswerLink({ id }: { id: string }) {
  return <Link className="tl-ref" to={'/answers/' + id}>Read the full answer</Link>;
}

export function ChartLink({ stop, year }: { stop?: string; year?: number }) {
  if (!stop && (!year || year < -4004 || year > 1881)) return null;
  const id = stop ?? 'year-' + year;
  return <Link className="tl-ref" to={'/timeline?view=adams&spot=' + id}>
    {stop === 'wall' ? 'See the Great Wall on Adams’ chart' : stop ? 'Open Adams’ chart' : 'Find ' + fmtYear(year!) + ' on Adams’ chart'}
  </Link>;
}

export function Source({ href, children }: { href: string; children: string }) {
  return <a className="history-source" target="_blank" rel="noreferrer" href={href}>{children} <ExternalLink size={13} aria-hidden /></a>;
}
