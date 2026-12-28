import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import {
  BOOKS, bookByNumber, formatVerse, isValidVerse, readerPath, stepVerse, vBook, vChapter, vVerse, verseCount, vid,
  type OTTexts, type SourceBook,
} from '@sb/shared';
import { loadPack, plainError, useBible, usePackState, verseTextOf } from '../lib/library';
import { BackLink, useTitle } from '../components/ui';
import { TranslationInfo } from '../components/TranslationInfo';
import { ageGreek, antiochene, robker } from '../lib/antiochene';
import { peshittaEnglish } from '../lib/peshitta';
import { ceriani, etcbc, lagarde, Witnesses } from '../components/AhaziahStudy';

const focus = 14022002;
const ot = BOOKS.filter(b => b.t === 'OT');
const options = (n: number) => Array.from({ length: n }, (_, i) => <option key={i + 1}>{i + 1}</option>);
const draft = 'AI-assisted study translation · awaiting specialist review';
const external = { target: '_blank', rel: 'noreferrer' };

function Source({ title, language, book, position, note }: {
  title: string; language: 'grc' | 'he' | 'syr' | 'en'; book: SourceBook; position: string | null; note?: ReactNode;
}) {
  const [ch, verse] = position?.split(':') ?? [];
  const reading = book[+ch]?.find(([n]) => n === verse)?.[1];
  const [open, setOpen] = useState(false);
  const [chapter, setChapter] = useState(book[+ch] ? +ch : +Object.keys(book)[0]);
  const attrs = { lang: language, dir: language === 'he' || language === 'syr' ? 'rtl' : 'ltr' };
  return <div className="ot-source">
    <h3>{title} {position && <bdi>{position}</bdi>}</h3>
    {reading ? <p {...attrs}>{reading}</p> : <p className="quiet small">No direct match at this number. Browse the source chapters below.</p>}
    {note && <p className="tiny quiet">{note}</p>}
    <details onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>Read chapter in {title}</summary>
      {open && <div className="ot-chapter">
        <label>Source chapter <select className="select" value={chapter} onChange={e => setChapter(+e.target.value)}>
          {Object.keys(book).map(n => <option key={n}>{n}</option>)}
        </select></label>
        {!book[chapter].length && <p>There is no separate text for this chapter in this edition. For Proverbs 30, see chapter 24.</p>}
        {book[chapter].map(([n, text]) =>
          <p key={n} {...attrs} className={+ch === chapter && n === verse ? 'ot-current' : ''}><bdi dir="ltr">{n === '0' ? 'Intro' : n}</bdi> {text}</p>)}
      </div>}
    </details>
  </div>;
}

function renderScans(book: string, ch: number) {
  const pages = book === '2KI' && ch === 8 ? [371, 372] : book === '2CH' && ch === 21 ? [442, 443] : book === '2CH' && ch === 22 ? [443] : [];
  return <p className="small"><a href={lagarde} {...external}>Lagarde’s Greek edition (1883)</a>
    {pages.map(n => <span key={n}> · <a href={lagarde + '/page/' + n + '/mode/1up'} {...external}>p. {n}</a></span>)}</p>;
}

function AgeNotes({ id }: { id: number }) {
  const kings = id === 12008026;
  return <div className="ot-guide">
    <strong>{kings ? '22 in Kings' : '42, 22 or 20?'} · One year on the throne</strong>
    <p>{kings ? 'Here the Masoretic Hebrew, Brenton, Lagarde and the Syriac agree on the age. Compare how they name Athaliah’s father.' :
      'The KJV and JPS follow the Hebrew here (42). Lagarde’s Greek and the Peshitta give 22. Brenton gives 20. All give one year in Jerusalem.'}</p>
    <details><summary>Read the numbers word by word</summary>
      <dl>
        <dt>Masoretic Hebrew</dt>
        <dd><bdi lang="he">{kings ? 'עשרים' : 'ארבעים'}</bdi> ({kings ? 'twenty, H6242' : 'forty, H705'}) + <bdi lang="he">ושתים</bdi> (and two, H8147) · <bdi lang="he">ושנה אחת</bdi> (and one year).</dd>
        <dt>Lucianic Greek</dt>
        <dd><span lang="grc">εἴκοσι καὶ δύο</span> (twenty and two) · <span lang="grc">ἐνιαυτὸν{kings ? '' : ' ἕνα'}</span> ({kings ? 'a year' : 'one year'}).</dd>
        {!kings && <><dt>Brenton’s Greek</dt><dd><span lang="grc">εἴκοσι</span> (twenty) · <span lang="grc">ἐνιαυτὸν ἕνα</span> (one year). The word for one belongs to the reign, even if a word list puts it next to twenty.</dd></>}
        <dt>Syriac Peshitta</dt>
        <dd><bdi lang="syr">ܥܣܪܝܢ</bdi> (twenty) + <bdi lang="syr">ܘܬܪܬܝܢ</bdi> (and two) · <bdi lang="syr">ܘܫܢܬܐ ܚܕܐ</bdi> (and one year).</dd>
      </dl>
      <p>Pointing and accents are simplified in these word helps. The complete readings follow below.</p>
    </details>
  </div>;
}

function Readings({ id, data }: { id: number; data: OTTexts | null }) {
  const b = bookByNumber(vBook(id))!.id, c = vChapter(id), v = vVerse(id);
  const here = c + ':' + v;
  const locate = (which: keyof OTTexts['locations']) => {
    const label = data?.locations[which][id];
    return label === undefined ? here : label;
  };
  const heb = locate('hebrew'), gr = locate('brenton');
  const hasDraft = !!antiochene[b]?.[c];
  return <>
    <div className="ot-grid">
      {hasDraft && <article>
        <div className="translation-heading"><h2>Lucianic Greek</h2><TranslationInfo id="lucianic" /></div>
        <Source title="English from Lagarde" language="en" book={antiochene[b]} position={here} note={draft} />
        {ageGreek[id] && <div className="ot-source"><h3>Greek · {here}</h3><p lang="grc">{ageGreek[id]}</p></div>}
        {renderScans(b, c)}
      </article>}
      {(data || hasDraft) && <article>
        <div className="translation-heading"><h2>Syriac Peshitta</h2><TranslationInfo id="peshitta" /></div>
        {hasDraft && <Source title="English from Syriac" language="en" book={peshittaEnglish[b]} position={here} note={draft} />}
        {data && <Source title="Syriac" language="syr" book={data.syriac[b]} position={heb} note="Suggested location by verse number. Syriac divisions can differ." />}
        {hasDraft && <p className="small">Ceriani’s Syriac facsimile · {b === '2KI'
          ? <a href={ceriani + 'n437/mode/1up'} {...external}>p. 259</a>
          : <><a href={ceriani + 'n176/mode/1up'} {...external}>p. 520</a>{c === 22 && <> · <a href={ceriani + 'n175/mode/1up'} {...external}>p. 521</a></>}</>}</p>}
        <p className="tiny quiet"><a href={etcbc} {...external}>ETCBC text</a> · <a href="https://doi.org/10.5281/zenodo.1464757" {...external}>van Peursen et al. (2018)</a> · Reformatted Syriac and study translations under <a href="https://creativecommons.org/licenses/by-nc/4.0/" {...external}>CC BY-NC 4.0</a>.</p>
      </article>}
      {data && <>
        <article>
          <div className="translation-heading"><h2>Masoretic tradition</h2><TranslationInfo id="jps" short="JPS" /></div>
          <Source title="JPS 1917" language="en" book={data.jps[b]} position={here} note="Jewish Publication Society · English from Hebrew" />
          <Source title="Hebrew" language="he" book={data.hebrew[b]} position={heb} />
          <p className="tiny quiet">Public domain · eBible.org · <a href="https://ebible.org/engjps/" {...external}>English</a> · <a href="https://ebible.org/hbo/" {...external}>Hebrew</a></p>
        </article>
        <article>
          <div className="translation-heading"><h2>Brenton’s Septuagint</h2><TranslationInfo id="brenton" /></div>
          <Source title="Brenton 1851" language="en" book={data.brenton[b]} position={gr} note="English from Greek · some names have Greek spellings" />
          <Source title="Greek" language="grc" book={data.greek[b]} position={gr} />
          <p className="tiny quiet">Public domain · eBible.org · <a href="https://ebible.org/eng-Brenton/" {...external}>English</a> · <a href="https://ebible.org/grcbrent/" {...external}>Greek</a></p>
        </article>
      </>}
    </div>
    <details className="push" open={!hasDraft}>
      <summary>Where to read more Lucianic Greek and Syriac</summary>
      <p>The two new English drafts cover <Link to="/texts/12008001">2 Kings 8</Link>, <Link to="/texts/14021001">2 Chronicles 21</Link> and <Link to="/texts/14022001">2 Chronicles 22</Link>. They follow their respective editions, use familiar English names and distinguish Joram of Israel from Jehoram of Judah. The Syriac repeatedly has Edom where the KJV has Syria in these passages.</p>
      <p>Lagarde’s Greek is an early printed reconstruction of the Antiochene tradition. The scan gives the Greek for the full chapters. The Syriac here comes from the Electronic Peshitta Text without the printed variant notes. See also the published <a href="https://gorgiaspress.com/antiochbible" {...external}>Antioch Bible Syriac–English series</a>.</p>
      {!hasDraft && renderScans(b, c)}
      <h3>Jonathan Robker’s English from the Antiochene Greek</h3>
      <p>These links open the translator’s own articles. Locations follow 1 Kings where possible. The Greek divides the books differently.</p>
      <div className="row wrap">{robker.map(([ref, link]) => <a key={ref} href={link} {...external}>{ref}</a>)}</div>
    </details>
  </>;
}

export default function OldTestament() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { bible, error: bibleError } = useBible();
  const [data, setData] = useState<OTTexts | null>(null);
  const [failure, setFailure] = useState('');
  const [retry, setRetry] = useState(0);
  const progress = usePackState()['ot-texts']?.progress;
  const valid = Number.isSafeInteger(id) && isValidVerse(id) && vBook(id) <= 39;
  useTitle(valid ? formatVerse(id) + ' · Old Testament texts' : 'Old Testament texts');
  useEffect(() => {
    let active = true;
    setFailure('');
    loadPack<OTTexts>('ot-texts').then(pack => { if (active) setData(pack); }, err => { if (active) setFailure(plainError(err)); });
    return () => { active = false; };
  }, [retry]);
  if (!valid) return <Navigate replace to={'/texts/' + focus} />;
  const b = vBook(id), c = vChapter(id), v = vVerse(id);
  const go = (next: number) => navigate('/texts/' + next);
  return <div className="page ot-page">
    <BackLink to={readerPath(id)}>Reader · {formatVerse(id)}</BackLink>
    <h1>Old Testament texts</h1>
    <div className="ot-pick">
      <label>Book<select className="select" value={b} onChange={e => go(vid(+e.target.value, 1, 1))}>{ot.map(x => <option key={x.id} value={x.n}>{x.name}</option>)}</select></label>
      <label>Chapter<select className="select" value={c} onChange={e => go(vid(b, +e.target.value, 1))}>{options(ot[b - 1].chapters)}</select></label>
      <label>Verse<select className="select" value={v} onChange={e => go(vid(b, c, +e.target.value))}>{options(verseCount(b, c))}</select></label>
    </div>
    <div className="row between wrap">
      <button className="btn small" disabled={!stepVerse(id, -1)} onClick={() => go(stepVerse(id, -1))}>Previous</button>
      <strong>{formatVerse(id)}</strong>
      <button className="btn small" disabled={vBook(stepVerse(id, 1)) > 39} onClick={() => go(stepVerse(id, 1))}>Next</button>
    </div>
    <blockquote className="pinned"><strong>King James Version</strong><br />{bible ? verseTextOf(bible, id) : bibleError || 'Loading KJV…'}</blockquote>
    {ageGreek[id] && <AgeNotes id={id} />}
    <nav aria-label="Ahaziah study" className="row wrap small">
      <Link to="/texts/14022002">2 Chronicles 22:2</Link>
      <Link to="/texts/12008026">2 Kings 8:26</Link>
      <Link to="/answers/ahaziah">Why 22 or 42? · Family and reigns</Link>
    </nav>
    <p className="small quiet">Compare by verse number. A suggested match can differ in wording or order. Open a chapter to check its context. Greek Esther and Daniel include extra material. English drafts from Lagarde and the Peshitta cover 2 Kings 8 and 2 Chronicles 21–22.</p>
    {failure ? <div role="alert">{failure} <button className="btn" onClick={() => setRetry(retry + 1)}>Retry download</button></div> :
      !data && <p role="status">Opening the offline comparison library… {progress && Math.round(100 * progress.loaded / progress.total) + '%'}</p>}
    <Readings key={id} id={id} data={data} />
    <details className="push"><summary>Manuscripts and dates for 2 Chronicles 22:2</summary><Witnesses /></details>
  </div>;
}
