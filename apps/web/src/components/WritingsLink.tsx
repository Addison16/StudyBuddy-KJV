import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import '../styles/writings-link.css';

// A small bookplate for the study shelf. No remote artwork or fonts.
export function Bookplate() {
  return (
    <svg className="wr-plate" viewBox="0 0 128 112" fill="none" aria-hidden="true">
      <g stroke="#e9c88c" strokeLinecap="round">
        <circle cx="64" cy="53" r="44" opacity=".3" />
        <circle cx="64" cy="53" r="40" opacity=".45" strokeDasharray="1 4" />
        <path d="M64 4v10m0 13v12M44 9l4 9m36-9-4 9M31 19l6 6m60-6-6 6M14 33l10 5m90-5-10 5" opacity=".8" />
        <path d="m64 11 2.4 7.6L74 21l-7.6 2.4L64 31l-2.4-7.6L54 21l7.6-2.4Z" fill="#fbe3aa" />
        <path d="M7 63Q4 67 8 72l53 27q4 2 9 0l50-26q3-5 0-10L65 42Z" fill="#321e29" strokeWidth="2" />
        <path d="M9 59v9l55 27 54-27v-9" fill="#987044" />
        <path d="M10 65 64 92l53-27M10 62l54 27 53-27" opacity=".85" />
        <path d="M64 87Q54 75 8 60l43-21q10 1 13 7 5-6 14-7l42 21Q78 73 64 87Z" fill="#dfbe88" />
        <path d="M64 85Q54 73 12 57l36-20q12 1 16 8Z" fill="#fff1c8" />
        <path d="M64 85q11-13 52-28L80 37q-12 1-16 8Z" fill="#f8dfa9" />
      </g>
      <g stroke="#946039" strokeLinecap="round">
        <path d="M64 46v37m-6-35q-3-4-10-5l-21 12 24 11 7 5M70 48q3-4 10-5l21 12-24 11-7 5" opacity=".7" />
        <path d="m38 52 11 5m-6-8 11 5m-21 1 21 10m-16-9 18 8m34-12L74 60m11-11-11 5m21 1L74 65m16-9-12 6" opacity=".8" />
      </g>
      <path d="m88 52 6 3-14 23v23l-4-2-5 7V81Z" fill="#b14232" stroke="#f3bb79" />
    </svg>
  );
}

export function WritingsLink({ group = false }: { group?: boolean }) {
  return (
    <Link className="wr-banner" to={group ? '/studies/apocrypha?view=group' : '/studies/apocrypha'}>
      <Bookplate />
      <span>
        <span className="wr-label">{group ? 'Group study' : 'Study only'} · Outside the 66 books</span>
        <strong>Apocrypha &amp; other writings</strong>
        <span className="wr-caption">Compare the 1611 KJB Apocrypha, 1–3 Enoch, Jubilees and Jasher with Scripture.</span>
      </span>
      <ChevronRight size={20} aria-hidden />
    </Link>
  );
}
