import { Source } from './Links';

export default function EraGuide() {
  return <details className="history-details era-guide">
    <summary>BC, AD, BCE and CE · When did the labels change?</summary>
    <p>There was no worldwide changeover. Some writers prefer BCE and CE for readers of different faiths. Others keep the explicit reference to Christ. Study Buddy uses BC and AD for the same years.</p>
    <dl>
      <div><dt>4 BC = 4 BCE</dt><dd><strong>BC</strong> means Before Christ. <strong>BCE</strong> means Before Common Era.</dd></div>
      <div><dt>AD 380 = 380 CE</dt><dd><strong>AD</strong> stands for <em>Anno Domini</em>, Latin for “in the year of our Lord.” <strong>CE</strong> means Common Era.</dd></div>
    </dl>
    <p>“After Death” is a common mix-up. The count was meant to begin with Christ’s birth. The exact year of his birth is debated. In both historical systems, 1 BC leads straight to AD 1, with no year zero.</p>
    <ul>
      <li><strong>About AD 525</strong> · Dionysius Exiguus used the year of the Lord when preparing tables for the date of Easter.</li>
      <li><strong>AD 731</strong> · Bede’s history of the English church helped spread this way of numbering years.</li>
      <li><strong>AD 1708</strong> · An English publication used the words “common era.” The phrase and the abbreviations have different histories.</li>
      <li><strong>AD 1856</strong> · Look at the title of Morris Jacob Raphall’s <Source href="https://books.google.com/books?id=12X2Q6tR4jIC">Post-Biblical History of the Jews</Source>. It includes both 420 B.C.E. and 70 C.E. This shows that both abbreviations were in print by then.</li>
      <li><strong>AD 2015</strong> · An <Source href="https://www.acara.edu.au/_resources/Changes_to_the_F-10_Australian_Curriculum.pdf#page=117">Australian history curriculum document</Source> printed both labels side by side, including AD (CE).</li>
      <li><strong>AD 2019</strong> · The <Source href="https://style.mla.org/bc-ad-bce-ce/">Modern Language Association</Source> explained its preference for BCE and CE while leaving the choice to writers. The <Source href="https://information-services.ed.ac.uk/editorial-style-guide/dates-numbers/dates-days">University of Edinburgh</Source> also allows both pairs.</li>
    </ul>
    <p className="era-sources"><Source href="https://www.worldhistory.org/article/1041/the-origin--history-of-the-bcece-dating-system/">History of the labels</Source>
      <Source href="https://www.timeanddate.com/calendar/ce-bce-what-do-they-mean.html">Meaning and usage</Source>
      <Source href="https://eclipse.gsfc.nasa.gov/help/dates.html">NASA on counting years</Source></p>
  </details>;
}
