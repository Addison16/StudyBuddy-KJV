import type { HistoryItem } from './history';

export const plateSource = 'https://commons.wikimedia.org/wiki/File:Adams_Synchronological_Chart,_1881.jpg';
export const greatWall: HistoryItem = {
  year: -220, date: 'About 220 BC', title: 'Great Wall of China', method: 'Estimated', adams: 'wall',
  detail: 'Adams labels this drawing “Chinese Wall” and gives 263–236 BC. UNESCO dates Qin Shi Huang’s joining of earlier fortifications to about 220 BC. Work on the defenses continued into the Ming dynasty (AD 1368–1644).',
  source: 'UNESCO · The Great Wall', href: 'https://whc.unesco.org/en/list/438/',
};
export const adamsRecord: HistoryItem = {
  year: 1881, date: 'AD 1881', title: 'Adams’ Synchronological Chart of Universal History',
  method: 'Printed date', topic: 'Historical charts', kind: 'Illustrated chronology', adams: 'adam',
  detail: 'Sebastian C. Adams traced Bible genealogies alongside kingdoms, inventions, maps and portraits. Follow the line from Adam through the centuries, or find the Great Wall of China near the bottom. This date identifies the edition.',
  source: 'David Rumsey Map Collection via Wikimedia Commons', href: plateSource,
};
