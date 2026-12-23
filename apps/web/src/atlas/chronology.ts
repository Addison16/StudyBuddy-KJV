import { fmtYear, formatPassage } from '@sb/shared';
import type { HistoryItem } from '../lib/history';
import objects from './collection.json';
import events from './events.json';

// Keep astronomical year zero internal to distance calculations. In a civil label
// 1 BC and AD 1 are adjacent. No elapsed century is gained at the boundary.
export const axis = (year: number) => year < 0 ? year + 1 : year;
export const civil = (year: number) => year <= 0 ? year - 1 : year;
export const firstYear = -4004;
export const extent = (end: number) => axis(end) - axis(firstYear);
export const metObject = (id: number) => 'https://www.metmuseum.org/art/collection/search/' + id;
export const theo = 'https://github.com/robertrouse/theographic-bible-metadata';
export const bySa = 'https://creativecommons.org/licenses/by-sa/4.0/';

export type RecordItem = HistoryItem & { object?: number };
export const collection: RecordItem[] = (objects as [number, HistoryItem['topic'], number, string, string, string][]).map(
  ([object, topic, year, date, title, period]) => {
    const printed = object === 466569;
    const dated = /^dated /i.test(date);
    const context = object === 321524
      ? 'Nebuchadnezzar describes a Babylonian temple project. Kings names the same ruler in a different setting.'
      : '';
    const conflict = object === 763940;
    const warning = conflict ? 'The catalog pairs AH 1265 with AD 1860. AH 1265 falls in 1848–49. Filed under the listed civil year while the discrepancy remains unresolved.' : '';
    return {
      object, topic: printed ? 'Bible printing' : topic, year, date: date.replace('; ', ' · '), title,
      method: conflict ? 'Conflicting dates' : dated ? 'Dated record' : printed ? 'Printed date' : 'Estimated',
      detail: [period, context, warning].filter(Boolean).join(' · '), ref: object === 321524 ? '2 Kings 24:1' : undefined,
      alternate: conflict ? { label: 'British Library · AH 1265', href: 'https://searcharchives.bl.uk/catalog/032-003690072' } : undefined,
      source: 'The Met · ' + object, href: metObject(object),
    };
  },
);

export const extended = (events as [number, number, string, number, number, number][]).map(([id, year, title, start, end, range]) => ({
  id, year, title, start, ref: formatPassage({ start, end }), approximate: !!range,
}));

export const periods = [
  // Start, end, short label, source, context. Bar ends mark a transition,
  // not a claim that boundaries or political control were uniform.
  [-3100,-2649,'Dynastic Egypt','02/afe','Early dynasties join the Nile valley under royal rule.'],
  [-2900,-2350,'Sumerian cities','02/wam','Early Dynastic Mesopotamia includes competing city-states in the south.'],
  [-2649,-2150,'Old Kingdom','02/afe','The pyramids at Giza belong to this period. Egyptian dates follow a separate chronology from the biblical ages.'],
  [-2350,-2150,'Akkad','02/wam','Akkadian kings bring multiple Mesopotamian cities under one dynasty.'],
  [-2112,-2004,'Ur III','02/wam','Officials in the Third Dynasty of Ur track goods and labor on clay tablets.'],
  [-2030,-1640,'Middle Kingdom','03/afe','Egyptian kings reunite much of the Nile valley.'],
  [-2000,-1600,'Old Babylonian','03/wam','Southern Mesopotamia during the age of Hammurabi. This period is much earlier than the Babylonian exile.'],
  [-1574,-1157,'Kassite Babylon','03/wam','Kassite rulers hold power in Babylonia for several centuries.'],
  [-1550,-1070,'New Kingdom','03/afe','Egyptian power reaches into Nubia and the Levant. The chart does not identify a pharaoh of the Exodus.'],
  [-1350,-1100,'Middle Assyria','03/wam','Assyria expands its power from northern Mesopotamia.'],
  [-1070,-712,'Divided Egypt','04/afe','Several royal houses share power during Egypt’s Third Intermediate Period.'],
  [-911,-612,'Assyria','04/wam','The Neo-Assyrian empire campaigns against Israel and Judah. Nineveh falls in 612 BC.'],
  [-712,-332,'Late Egypt','04/afe','The Late Period includes intervals of Persian rule before Alexander arrives.'],
  [-700,-480,'Archaic Greece','04/eusb','Greek city-states and settlements expand across the Mediterranean.'],
  [-612,-539,'Babylon','04/wam','The Neo-Babylonian empire dominates after the fall of Nineveh. Its kings had already begun to rule in Babylon.'],
  [-559,-330,'Persia','04/wai','The Achaemenid period in Iran. Cyrus captures Babylon in 539 BC.'],
  [-509,-27,'Roman Republic','04/eust','Roman rule spreads across the Mediterranean before the emperors.'],
  [-480,-323,'Classical Greece','04/eusb','Greek cities face Persia and later the rise of Macedon.'],
  [-332,-30,'Greek Egypt','04/afe','Macedonian and Ptolemaic Egypt, from Alexander to Cleopatra.'],
  [-323,-31,'Hellenistic age','04/eusb','Greek-speaking kingdoms develop after the death of Alexander.'],
  [-247,224,'Parthia','04/wai','The Arsacid dynasty rules in Iran east of the Roman frontier.'],
  [-27,393,'Imperial Rome','roman','The Met’s survey of the Roman Empire covers Augustus through the late fourth century. Roman rule continues beyond this survey.'],
  [224,651,'Sasanian Persia','05/wai','The Sasanian dynasty rules in Iran during much of late antiquity.'],
  [330,1453,'Byzantium','dynasties','The eastern Roman empire endures with its capital at Constantinople.'],
  [661,750,'Umayyads','dynasties','The caliphate based in Damascus oversees the building of the Dome of the Rock.'],
  [750,1258,'Abbasids','dynasties','Baghdad becomes an influential center of learning and book production.'],
  [1299,1923,'Ottomans','dynasties','The Met’s periodization spans the rise of the dynasty through the transition to the Republic of Türkiye.'],
] as const;

export function periodSource(key: string) {
  const root = 'https://www.metmuseum.org/';
  if (key === 'roman') return root + 'essays/the-roman-empire-27-b-c-393-a-d';
  if (key === 'dynasties') return root + 'learn/educators/curriculum-resources/art-of-the-islamic-world/introduction/chronology';
  return root + 'toah/ht/' + key + '.html';
}

export const kingdoms: HistoryItem[] = periods.map(([year, end, title, key, detail]) => ({
  title, year, date: fmtYear(year) + ' – ' + fmtYear(end), method: 'Estimated', detail,
  href: periodSource(key), source: 'The Metropolitan Museum of Art',
}));
