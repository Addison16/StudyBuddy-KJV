import { Link } from 'react-router';
import { formatVerse, readerPath } from '@sb/shared';
import { RefText } from './ui';
import '../styles/ot-texts.css';

export const lagarde = 'https://archive.org/details/librorumveterist00laga';
// The scan is bound right-to-left. Printed page 520 is image n176.
export const ceriani = 'https://archive.org/details/CerianiTranslatioSyraPescittoVeterisTestamentiExCodiceAmbrosiano/page/';
export const etcbc = 'https://github.com/ETCBC/peshitta/tree/9850f5addade26f681334aa475570bef9b0b440a/plain/0.2';

const kings = [
  ['Omri', 'Six years of sole rule proposed out of twelve total', 6, 11016023],
  ['Ahab', 'Son of Omri', 22, 11016029],
  ['Ahaziah of Israel', 'Son of Ahab · Samaria', 2, 11022051],
  ['Joram of Israel', 'Son of Ahab · also called Jehoram', 12, 12003001],
] as const;

export function Witnesses() {
  return <section className="ot-dates">
    <h2>Copies behind the readings</h2>
    <p className="small">These dates describe surviving copies. A translation can be much older than a manuscript. The English below summarizes the age and reign in 2 Chronicles 22:2. Follow the links to distinguish a scan from an edited text.</p>
    <dl>
      <dt>4th century · Codex Vaticanus (B)</dt>
      <dd>Greek · Twenty years old, one year as king. <a href="https://digi.vatlib.it/view/MSS_Vat.gr.1209" target="_blank" rel="noreferrer">Vatican Library</a> · <a href="https://archive.org/details/p3oldtestamentingr02broo/page/519/mode/1up" target="_blank" rel="noreferrer">Greek text and variants, p. 519</a></dd>
      <dt>5th century · Codex Alexandrinus (A)</dt>
      <dd>Greek · Twenty years old, one year as king. <a href="https://theosislibrary.com/library/verified-lxx-alexandrinus-2chronicles-22" target="_blank" rel="noreferrer">Scan, folio 266v and transcription</a></dd>
      <dt>About the 6th–7th century · Codex Ambrosianus (7a1)</dt>
      <dd>Syriac · The Peshitta edition here gives twenty-two years old, one year as king. This Milan manuscript underlies the edition. The English follows the edited text, which can differ from a single copy. <a href="https://syriaca.org/work/14" target="_blank" rel="noreferrer">Catalogue</a> · <a href={ceriani + 'n176/mode/1up'} target="_blank" rel="noreferrer">2 Chronicles 22:2, p. 520</a> · <a href={ceriani + 'n437/mode/1up'} target="_blank" rel="noreferrer">2 Kings 8:26, p. 259</a>. In Ceriani’s facsimile, look for the verse number beside the left column on each page.</dd>
      <dt>About AD 1008–1009 · Leningrad Codex (B19a)</dt>
      <dd>Masoretic Hebrew · Forty-two years old, one year as king. <a href="https://www.tanach.us/Tanach.xml?2Chr22:2" target="_blank" rel="noreferrer">Hebrew transcription</a></dd>
    </dl>
    <p className="small">The Septuagint (LXX) is a family of Greek texts. The Lucianic or Antiochene tradition is one branch. <a href={lagarde + '/page/443/mode/1up'} target="_blank" rel="noreferrer">Lagarde’s 1883 printed reconstruction</a> gives twenty-two here. That date belongs to the editor’s book. The <a href="https://gedsh.bethmardutho.org/Peshitta" target="_blank" rel="noreferrer">Old Testament Peshitta</a> began taking shape in the early centuries AD. Its books have different histories.</p>
  </section>;
}

export function AhaziahStudy() {
  return <section className="answer-part ot-study">
    <h2>Two kings named Ahaziah</h2>
    <div className="ot-pair">
      <div><strong>Judah · 1 year</strong><br />Son of Jehoram and Athaliah. Ruled in Jerusalem. <RefText text="2 Kings 8:25-26" /></div>
      <div><strong>Israel · 2 years</strong><br />Son of Ahab. Ruled in Samaria. <RefText text="1 Kings 22:51" /></div>
    </div>
    <div className="row wrap">
      <Link className="btn primary" to="/texts/14022002">Compare 2 Chronicles 22:2</Link>
      <Link className="btn" to="/texts/12008026">Compare 2 Kings 8:26</Link>
    </div>
    <h2>How the proposed 42 is counted</h2>
    <p>Leslie McFall suggests that Chronicles counts the reigns of four kings of northern Israel. All four are on the maternal side of the story.</p>
    <table className="ot-reigns">
      <caption>House of Omri · Israel only</caption>
      <thead><tr><th scope="col">King</th><th scope="col">Years counted</th><th scope="col">KJV</th></tr></thead>
      <tbody>{kings.map(([name, family, years, id]) =>
        <tr key={id}><th scope="row">{name}<span>{family}</span></th><td>{years}</td><td><Link to={readerPath(id)}>{formatVerse(id, 'short')}</Link></td></tr>)}</tbody>
      <tfoot><tr><th scope="row">Proposed total</th><td>42</td><td>6 + 22 + 2 + 12</td></tr></tfoot>
    </table>
    <p><strong>Ahaziah of Judah’s one year stays outside the sum.</strong> The six for Omri is an inference. The verse gives twelve years in all and six in Tirzah. Using all twelve would give 48. Overlapping royal years also make the total an uncertain measure of elapsed time.</p>
    <h2>How the families connect</h2>
    <ol className="ot-lineage">
      <li><strong>Jehoshaphat of Judah</strong> was Jehoram’s father. <RefText text="2 Chronicles 21:1" /></li>
      <li><strong>Jehoram of Judah and Athaliah</strong> joined the two houses by marriage. <RefText text="2 Kings 8:18" /> · <RefText text="2 Chronicles 22:1-2" /></li>
      <li><strong>Ahaziah of Judah</strong> was their son. He was also a son-in-law of Ahab’s house. The verse leaves the bride unnamed. <RefText text="2 Kings 8:27" /></li>
      <li><strong>Joash</strong> was Ahaziah’s son. His mother was Zibiah of Beersheba. Her descent from Omri is unestablished. <RefText text="2 Chronicles 22:11" /> · <RefText text="2 Chronicles 24:1" /></li>
    </ol>
    <details className="push">
      <summary>Was Athaliah Ahab’s daughter or sister?</summary>
      <p>Omri fathered Ahab (<RefText text="1 Kings 16:29" />). A common reading takes Athaliah as Ahab’s daughter and Omri’s granddaughter, with daughter used for a descendant. The KJV calls Jehoram’s wife Ahab’s daughter and Ahaziah’s mother Omri’s daughter. Lagarde’s Greek calls her Ahab’s daughter even in Chronicles 22:2.</p>
      <p>The Syriac text here calls Jehoram’s wife Ahab’s sister, identifies Athaliah as Omri’s daughter and calls Ahaziah the son of Ahab’s sister. That gives a second family tree with Athaliah one generation closer to Omri. Either reading connects the families.</p>
      <div className="row wrap"><Link to="/texts/12008018">2 Kings 8:18</Link><Link to="/texts/14021006">2 Chronicles 21:6</Link><Link to="/texts/14022003">2 Chronicles 22:3</Link></div>
    </details>
    <Witnesses />
  </section>;
}
