import { Link } from 'react-router';
import { ExternalLink } from 'lucide-react';
import { parseRef, readerPath, vChapter, vVerse } from '@sb/shared';

export function PassageLink({ reference }: { reference: string }) {
  const passage = parseRef(reference);
  if (!passage) return null;
  const range = passage.end > passage.start && vChapter(passage.start) === vChapter(passage.end);
  return <Link className="tl-ref" state={{ lookup: true }} to={readerPath(passage.start) +
    (range ? `${vVerse(passage.start) === 1 ? '/1' : ''}?end=${vVerse(passage.end)}` : '')}>{reference}</Link>;
}

export function AnswerLink({ id }: { id: string }) {
  return <Link className="tl-ref" to={'/answers/' + id}>Read the full answer</Link>;
}

export function Source({ href, children }: { href: string; children: string }) {
  return <a className="history-source" target="_blank" rel="noreferrer" href={href}>{children} <ExternalLink size={13} aria-hidden /></a>;
}
