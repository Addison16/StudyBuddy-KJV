import { BOOKS, formatVerse, parseRef, vid } from '@sb/shared';
import { library } from '../src/library';

// One phrase from every book, including short books, plus 34 fixed prompts.
// Build the quotation from the installed text, never from a model answer.
export function questions() {
  const phrases = BOOKS.map(b => {
    const id = vid(b.n, 1, 1);
    const words = library.verse(id)!.split(/\s+/);
    const fragment = words.slice(-10).join(' ');
    return { question: `Where is “${fragment}” found in the KJV?`, expected: formatVerse(id), category: 'phrase' };
  });
  const topics = [
    ['Is money the root of all evil?', '1 Timothy 6:10'],
    ['What is faith?', 'Hebrews 11:1'],
    ['What is sin?', '1 John 3:4'],
    ['What is charity?', '1 Corinthians 13:4'],
    ['What must I do to be saved?', 'Acts 16:30'],
    ['Where does the Bible say Jesus wept?', 'John 11:35'],
    ['What about the wages of sin?', 'Romans 6:23'],
    ['Where did Jesus say I am the way?', 'John 14:6'],
    ['What is the whole armour of God?', 'Ephesians 6:11'],
    ['Where does it mention the fruit of the Spirit?', 'Galatians 5:22'],
    ['When did the disciples first get called Christians at Antioch?', 'Acts 11:26'],
    ['What does the Bible say about a cheerful giver?', '2 Corinthians 9:7'],
    ['Who searched the scriptures daily?', 'Acts 17:11'],
    ['Where does it say the word was made flesh?', 'John 1:14'],
    ['Who is the author and finisher of our faith?', 'Hebrews 12:2'],
    ['Where is the valley of the shadow of death?', 'Psalms 23:4'],
    ['Where does Scripture mention a still small voice?', '1 Kings 19:12'],
    ['Which verse mentions a thorn in the flesh?', '2 Corinthians 12:7'],
    ['Where are the new heavens and a new earth mentioned?', 'Isaiah 65:17'],
    ['Who was cast into the den of lions?', 'Daniel 6:16'],
  ].map(([question, expected]) => ({ question, expected, category: 'topic' }));
  const written = [
    ['Compare Romans 8:26 and Romans 8:34. Who intercedes in each?', 'Romans 8:26'],
    ['Read Job 4:7 with Job 42:7. Whose words are in each?', 'Job 4:7'],
    ['Does Psalm 14:1 assert that God does not exist? Identify the speaker.', 'Psalms 14:1'],
    ['What is the gift in Romans 6:23? Distinguish the contrast.', 'Romans 6:23'],
    ['Explain James 2:17 alongside Ephesians 2:8-10.', 'James 2:17'],
    ['Who received the promise in Jeremiah 29:11? Read the setting.', 'Jeremiah 29:11'],
    ['Compare Galatians 3:28 with Romans 11:25. Identify interpretation.', 'Galatians 3:28'],
    ['Check the claim that 1 Corinthians 10:13 promises freedom from all hardship.', '1 Corinthians 10:13'],
    ['Does Genesis 1:1 name the age of the earth? Distinguish inference.', 'Genesis 1:1'],
    ['Does Jude 1:14 establish the entire book of Enoch as Scripture?', 'Jude 1:14'],
    ['Does John 19:19 establish what a particular Roman historian wrote?', 'John 19:19'],
    ['What does Acts 17:11 say to check? Explain without attributing it to a commentator.', 'Acts 17:11'],
    ['Compare John 3:16 with John 3:36. Explain the audience and context.', 'John 3:16'],
    ['Read Acts 8:37. Quote the KJV exactly and identify the speakers.', 'Acts 8:37'],
  ].map(([question, expected]) => ({ question, expected, category: 'written' }));
  return [...phrases, ...topics, ...written].map(item => ({ ...item, id: parseRef(item.expected)!.start }));
}
