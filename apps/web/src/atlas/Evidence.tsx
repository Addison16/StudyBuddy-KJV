import { Link, useSearchParams } from 'react-router';
import { ArrowUpRight, BookOpen, Landmark } from 'lucide-react';
import { isaiah, jehu, papyrus, pilate, quran, scrolls, sinai, tacitus } from '../lib/history';
import { broomStar, josephus, megiddo, paul, pliny, receivedHistory, resurrection, schmidt, testimonium } from '../lib/witnesses';
import { metObject } from './chronology';
import { AnswerLink, PassageLink, Source } from './Links';

export const questions = [
  {
    question: 'Was Isaiah 53 written after Jesus?', title: 'The suffering servant',
    refs: ['Isaiah 53:4-6', 'Acts 8:32-35'],
    reading: 'Acts shows Philip explaining Isaiah’s suffering servant as Jesus. Could that passage have been added after the crucifixion?',
    witnesses: [['Great Isaiah Scroll · Israel Museum', isaiah]],
    result: 'The Great Isaiah Scroll includes chapter 53 and dates to about 125 BC. The words were in circulation before Jesus. That rules out a first composition after his death. How they apply to Jesus is a question of interpretation.',
    term: 'Isaiah',
  }, {
    question: 'Did the Romans execute Jesus?', title: 'The trial and crucifixion',
    refs: ['John 19:13-18', 'Mark 15:15', '1 Corinthians 15:3-4'],
    reading: 'John and Mark describe Pilate handing Jesus over for crucifixion. A common reading of Qur’an 4:157 denies that Jesus was crucified. What do the earlier accounts tell us about the sentence and the execution?',
    witnesses: [['Josephus · Antiquities 18.63–64', testimonium], ['T. C. Schmidt · Oxford, 2025', schmidt],
      ['Tacitus · Annals 15.44', tacitus], ['Pilate inscription', pilate], ['John fragment · P90', papyrus(90)], ['Qur’an 4:157 · translation', quran]],
    result: 'The surviving text of Josephus says Pilate condemned Jesus to the cross. Scholars debate the original wording. Tacitus also reports an execution under Pilate. These later histories support the Gospel accounts. Neither is a Roman court record. The Caesarea inscription names Pilate but says nothing about Jesus. P90 preserves part of the trial and ends before the crucifixion.',
    term: 'Pilate',
  }, {
    question: 'Was Jesus called the Son before Islam?', title: 'A title in dispute',
    refs: ['John 1:14', 'John 20:31', '1 John 4:15'],
    reading: 'John identifies Jesus as the Son of God. Qur’an 4:171 calls Jesus the Messiah and a messenger, and rejects divine sonship. How early is the Christian wording?',
    witnesses: [['Codex Sinaiticus · fourth century', sinai], ['Qur’an 4:171 · translations', 'https://corpus.quran.com/translation.jsp?chapter=4&verse=171']],
    result: 'A complete Greek New Testament containing John survives from the fourth century. The teaching already existed centuries before Islam. The manuscript establishes the early presence of the teaching. It cannot settle the theological disagreement by its age alone.',
    term: 'Sinaiticus',
  }, {
    question: 'What did Birmingham actually date?', title: 'The skin and the ink',
    refs: ['Luke 1:26-35'],
    reading: 'Luke and surah 19 both describe Mary receiving news of a son. Can the dates often given for the Birmingham Qur’an settle when an account was written?',
    witnesses: [['Birmingham · contents and dates', 'https://www.birmingham.ac.uk/facilities/cadbury/birmingham-quran-mingana-collection/birmingham-quran/faqs'], ['Qur’an 19:16–21', 'https://quran.com/maryam/16-21']],
    result: 'AD 568–645 is the 95.4% range for the parchment. The leaves preserve parts of surahs 18, 19 and 20. They cannot serve as a physical witness to 4:157. A date for animal skin does not give the year the ink was applied.',
    term: 'Birmingham',
  }, {
    question: 'Who else recorded the kings of Israel?', title: 'Jehu in Assyrian records',
    refs: ['2 Kings 9:13', '2 Kings 10:36'],
    reading: 'Kings records Jehu’s rise and reign. What does an Assyrian king say about him?',
    witnesses: [['Black Obelisk · scene 2', jehu]],
    result: 'The Assyrian monument names Jehu and presents his tribute to Shalmaneser III. That supports his historical identity and adds a detail outside the biblical narrative. Royal propaganda presents the Assyrian king’s perspective.',
    term: 'Jehu',
  }, {
    question: 'Did Nebuchadnezzar build in Babylon?', title: 'A royal building project',
    refs: ['Daniel 4:30', '2 Kings 24:1'],
    reading: 'Daniel describes the king boasting of his work in Babylon. Kings names him in the account of Judah.',
    witnesses: [['Foundation cylinder · The Met', metObject(321524)]],
    result: 'An inscription credits Nebuchadnezzar II with rebuilding a temple in Babylon. That fits the setting and royal building activity. It does not independently record the conversation or the king’s dream.',
    term: 'Nebuchadnezzar',
  }, {
    question: 'Do all ancient Psalms appear in the same order?', title: 'Reading the Cave 11 scroll',
    refs: ['Psalms 133:1-3'],
    reading: 'Read the KJV song about brethren dwelling together, then look for its opening in the Israel Antiquities Authority’s exhibit.',
    witnesses: [['Psalms scroll · 11Q Psalms a', scrolls]],
    result: 'The scroll preserves familiar psalms in another order as well as compositions outside the KJV collection. Its arrangement illustrates the difference between the wording of a psalm and the order of a book.',
    term: 'Cave 11',
  }, {
    question: 'Who saw Jesus after he rose?', title: 'The resurrection of Jesus Christ', shelf: 'risen',
    refs: ['1 Corinthians 15:3-8', '1 Corinthians 15:14-20', 'Luke 24:34-43', 'John 20:24-29', 'Acts 1:3'],
    reading: 'Paul names Cephas, the twelve, James and other apostles. He reports an appearance to over five hundred at once and says he also saw Christ. What does he say he received, and what does he claim personally?',
    witnesses: [['Date of 1 Corinthians · AD 50s', paul], ['Cambridge · resurrection tradition', resurrection],
      ['P46 · 1 Corinthians 15', papyrus(46) + '?OSIS=1Cor.15.20'], ['P75 · Luke 24:34', papyrus(75) + '?OSIS=Luke.24.34']],
    result: 'Paul explicitly proclaims that Christ rose bodily and stakes the truth of the gospel on it. His letter records this testimony within a generation of the crucifixion. P46 preserves that testimony in a later copy. The five hundred are people Paul mentions in one account. Their individual statements do not survive here. The records show how early this was proclaimed. Believing God raised Jesus involves judging that testimony and its meaning.',
    term: 'P46',
  }, {
    question: 'Which records name Jesus outside the Bible?', title: 'Names and titles', shelf: 'jesus',
    refs: ['Galatians 1:19', 'John 20:28', 'Philippians 2:9-11'],
    reading: 'Look for the personal name Jesus and the title Christ. Which writers describe an execution, which identify a relative and which describe worship?',
    witnesses: [['Josephus · Antiquities 18.63–64', testimonium], ['Josephus · Antiquities 20.200', josephus],
      ['Tacitus · Annals 15.44', tacitus], ['Pliny · letter 10.96', pliny], ['Megiddo · Greek dedication', megiddo]],
    result: 'Book 18 of Josephus describes Jesus’ sentence under Pilate in a passage whose wording is disputed. In book 20 Josephus identifies James as the brother of Jesus called Christ. Tacitus reports the execution of Christus under Pilate. Pliny describes hymns to Christ. The mosaic dedication calls Jesus Christ God. None of these authors claims to have seen the risen Jesus.',
    term: 'Megiddo',
  }, {
    question: 'Which Greek text stands behind the KJV?', title: 'Textus Receptus', shelf: 'received',
    refs: ['1 John 5:7-8', 'John 3:16'],
    reading: 'Compare the dates of Erasmus, Stephanus and Beza with the first King James Bible. Where does the label Received Text enter the history?',
    witnesses: [['History of the Greek editions', receivedHistory], ['King James Bible · Library of Congress', 'https://www.loc.gov/exhibits/bibles/other-bibles.html'], ['Scrivener’s reconstruction', 'https://ebible.org/grctr/INT01.htm']],
    result: 'The KJV New Testament draws on a family of Greek editions printed before 1611. The name Textus Receptus grew out of the 1633 Elzevir preface. Scrivener later reconstructed the underlying Greek readings from the English translation.',
    term: 'Textus Receptus',
  }, {
    question: 'Could a comet explain the Star of Bethlehem?', title: 'The wise men and the 5 BC sighting',
    refs: ['Matthew 2:1-2', 'Micah 5:2', 'Matthew 2:4-6', 'Matthew 2:9-11', 'Luke 2:4-7'],
    reading: 'Who named Bethlehem before the wise men left Jerusalem? As you read Matthew 2:9, picture the difference between seeing a light ahead on the road and seeing it stand over the place where the child was.',
    witnesses: [[broomStar.source, broomStar.href], [broomStar.alternate.label, broomStar.alternate.href],
      ['Adair · testing the motion, 2026', 'https://www.nature.com/articles/s40494-026-03127-w'],
      ['Matney’s reply · Live Science', 'https://www.livescience.com/space/biblical-star-of-bethlehem-couldnt-have-been-a-real-object-physicist-claims-but-not-everyone-is-convinced']],
    result: 'The Han Shu records a “broom star” for more than 70 days in 5 BC. In one orbit Mark Matney modeled, a comet could seem to pause high over Bethlehem. Aaron Adair found no orbit that met his tests for leading travelers and then stopping. The ancient report gives too little detail to settle the question. June 8 is a proposed day for the journey. It cannot establish when Jesus was born.',
    term: 'Han Shu', answerId: broomStar.answerId,
  },
] as const;

export function Evidence() {
  const [params] = useSearchParams();
  const id = Number(params.get('case'));
  const item = questions[id] ?? questions[0];
  return <div className="evidence">
    <h2>Compare the evidence</h2>
    <p className="small quiet">Choose a question and read the passages alongside the historical sources.</p>
    <nav aria-label="Evidence questions">
      {questions.map((q, i) => <Link key={i} aria-current={item === q ? 'page' : undefined}
        to={'/timeline?view=documents&case=' + i} replace>{q.question}</Link>)}
    </nav>
    <article>
      <div className="eyebrow">{item.title}</div>
      <h3>{item.question}</h3>
      <section><h4><BookOpen size={16} aria-hidden />Read the KJV</h4>
        <p>{item.reading}</p><div className="row wrap">{item.refs.map(ref => <PassageLink key={ref} reference={ref}/>)}</div>
      </section>
      <section><h4><Landmark size={16} aria-hidden />Check the sources</h4>
        {item.witnesses.map(([name, href]) => <Source key={href} href={href}>{name}</Source>)}
      </section>
      <section><h4>What the evidence supports</h4><p>{item.result}</p>
        {'answerId' in item && <AnswerLink id={item.answerId} />}
      </section>
      <Link className="btn small" to={'/timeline?view=documents&' + ('shelf' in item ? 'shelf=' + item.shelf : 'q=' + encodeURIComponent(item.term))}>Find related records <ArrowUpRight aria-hidden /></Link>
    </article>
  </div>;
}
