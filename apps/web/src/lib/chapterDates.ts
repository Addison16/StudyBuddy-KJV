// Study notes for the chapter heading, independent of the selected edition and verse numbers.
// Each row starts at the given chapter and runs up to the next row in that book. The last
// two fields are the earliest and (if different) latest years, using the timeline's signed years.
import { fmtYear, type Book } from '@sb/shared';

type Period = [firstChapter: number, from: number, to?: number];
type Table = Record<string, Period[]>;

// Reading periods based on James Ussher's Annals. These are editorial groupings, including
// adjacent chapters in the same episode. A quotation or flashback doesn't move the whole
// chapter to that date. See docs/chapter-dates.md for the sources and scope.
const annals: Table = {
  GEN: [
    [1, -4004], [4, -3874, -3769], [5, -4004, -2448], [6, -2469, -2349], [7, -2349],
    [8, -2349, -2348], [9, -2348, -1998], [10, -2348, -2247], [11, -2346, -1922],
    [12, -1921], [14, -1913], [15, -1912], [16, -1911, -1910], [17, -1897], [21, -1896, -1891],
    [22, -1871], [23, -1859], [24, -1856], [25, -1856, -1773], [26, -1804, -1796],
    [27, -1760], [29, -1760, -1745], [31, -1739], [34, -1739, -1728], [35, -1739, -1716],
    [36, -1796, -1728], [37, -1728], [38, -1728, -1706], [39, -1728, -1717], [40, -1717],
    [41, -1715, -1708], [42, -1707], [43, -1706], [47, -1706, -1689], [48, -1689], [50, -1689, -1635],
  ],
  EXO: [[1, -1577, -1571], [2, -1571, -1491], [3, -1491], [40, -1490]],
  LEV: [[1, -1490]],
  NUM: [[1, -1490], [15, -1489], [20, -1452], [33, -1491, -1451], [34, -1452, -1451]],
  DEU: [[1, -1451]],
  JOS: [[1, -1451], [10, -1451, -1446], [13, -1446], [18, -1445], [20, -1444], [23, -1443]],
  JDG: [
    [1, -1446, -1405], [3, -1413, -1325], [4, -1305, -1285], [5, -1285], [6, -1252, -1245],
    [7, -1245], [8, -1245, -1236], [9, -1236, -1235], [10, -1210, -1188], [11, -1188],
    [12, -1181, -1157], [13, -1157, -1155], [14, -1137], [15, -1136], [16, -1117], [17, -1413, -1405],
  ],
  '1SA': [
    [1, -1157, -1116], [4, -1116], [7, -1116, -1095], [8, -1096, -1095], [10, -1095],
    [13, -1093], [15, -1093, -1063], [16, -1063], [17, -1063, -1060], [21, -1060, -1057],
    [27, -1057, -1055], [28, -1055],
  ],
  '2SA': [
    [1, -1055], [2, -1055, -1053], [3, -1055, -1048], [5, -1048, -1046], [6, -1045],
    [7, -1044], [9, -1044, -1038], [10, -1038, -1036], [11, -1035], [12, -1034],
    [13, -1032, -1030], [14, -1030, -1024], [15, -1024, -1023], [16, -1023], [21, -1021, -1017],
    [22, -1055, -1015], [24, -1017],
  ],
  '1KI': [
    [1, -1015], [2, -1015, -1014], [3, -1014, -1013], [5, -1013], [6, -1012, -1005], [7, -1005, -992],
    [8, -1004], [9, -1004, -992], [10, -992, -975], [11, -1015, -975], [12, -975], [13, -975, -974],
    [14, -975, -958], [15, -958, -914], [16, -954, -918], [17, -918, -901], [20, -901, -900],
    [21, -899], [22, -898, -896],
  ],
  '2KI': [
    [1, -897, -896], [2, -896], [3, -896, -895], [4, -896, -884], [8, -892, -884], [9, -884],
    [11, -884, -878], [12, -878, -839], [13, -856, -836], [14, -839, -784], [15, -810, -739],
    [16, -742, -726], [17, -730, -721], [18, -726, -710], [19, -710, -681], [20, -713, -698],
    [21, -698, -641], [22, -641, -624], [23, -623, -610], [24, -605, -599], [25, -590, -560],
  ],
  // 1 Chronicles 1–9 are genealogies across many generations.
  '1CH': [
    [10, -1055], [11, -1048, -1046], [12, -1056, -1048], [13, -1045], [14, -1047, -1046],
    [15, -1045], [17, -1044], [19, -1038, -1036], [20, -1035, -1018], [21, -1017],
    [22, -1017, -1016], [23, -1016], [27, -1017], [28, -1015],
  ],
  '2CH': [
    [1, -1015, -1013], [3, -1012, -1005], [5, -1004], [8, -1004, -992], [9, -992, -975],
    [10, -975], [11, -975, -974], [12, -972, -958], [13, -958, -955], [14, -955, -940],
    [15, -940], [16, -940, -914], [17, -914, -897], [18, -897], [20, -897, -889],
    [21, -892, -884], [22, -885, -884], [23, -878], [24, -878, -839], [25, -839, -810],
    [26, -810, -759], [27, -759, -742], [28, -742, -726], [29, -726], [32, -713, -698],
    [33, -698, -641], [34, -641, -624], [35, -623, -610], [36, -610, -536],
  ],
  EZR: [[1, -536], [3, -536, -535], [4, -535, -520], [5, -520, -519], [6, -519, -515], [7, -467], [10, -467, -466]],
  NEH: [[1, -455], [2, -454], [5, -454, -442], [6, -454], [12, -454, -442], [13, -442]],
  EST: [[1, -519, -518], [2, -518, -514], [3, -514, -509], [9, -509], [10, -509, -495]],
  MAT: [[1, -5], [2, -5, -4], [3, 26, 27], [4, 27, 31], [5, 31], [14, 30, 32], [15, 32], [19, 33]],
  MRK: [[1, 26, 31], [2, 31], [6, 30, 32], [7, 32], [10, 33]],
  LUK: [[1, -6, -5], [2, -5, 8], [3, 26, 27], [4, 27, 31], [5, 31], [9, 31, 32], [10, 32], [11, 33]],
  JHN: [[1, 26, 30], [2, 30], [4, 30, 31], [5, 31], [6, 32], [10, 32, 33], [11, 33]],
  ACT: [
    [1, 33], [8, 33, 34], [9, 35, 38], [10, 40], [11, 40, 44], [12, 44], [13, 45], [14, 45, 46],
    [15, 51, 53], [16, 53], [17, 53, 54], [18, 54, 56], [19, 57, 59], [20, 59, 60], [21, 60],
    [24, 60, 62], [25, 62], [28, 63, 65],
  ],
};

// Years in the dated section headings of Matthew Henry's Complete Commentary, collated by
// chapter. We use the reader’s Annals dates for its three Daniel milestones below.
const henry: Table = {
  RUT: [[1, -1312]],
  JOB: [[1, -1520]],
  ISA: [
    [1, -738], [2, -758], [7, -740], [13, -739], [14, -739, -726], [15, -725], [17, -712], [19, -710],
    [20, -713], [21, -714], [22, -718, -714], [23, -718], [28, -725], [30, -720], [32, -726], [33, -710],
    [34, -720], [36, -710], [39, -712], [40, -708], [49, -706],
  ],
  JER: [
    [1, -629], [3, -620], [5, -608], [7, -606], [16, -605], [17, -605, -600], [18, -600], [21, -590],
    [23, -600, -590], [24, -599], [25, -607], [26, -608], [27, -597], [29, -596], [30, -594], [32, -589],
    [35, -607], [37, -589], [39, -588], [44, -587], [45, -607], [46, -608], [47, -588], [48, -605],
    [49, -595], [52, -588],
  ],
  LAM: [[1, -588]],
  EZK: [
    [1, -595], [5, -594], [8, -593], [20, -592], [22, -591], [24, -590], [26, -588], [29, -589],
    [30, -572], [31, -588], [32, -587], [37, -586], [38, -585], [40, -574],
  ],
  DAN: [[2, -603], [3, -587], [4, -570, -562], [7, -555], [8, -553], [9, -538], [10, -534]],
  HOS: [
    [1, -768], [2, -764], [3, -760], [4, -758], [7, -750], [8, -745], [9, -740], [10, -730], [12, -723],
    [13, -722], [14, -720],
  ],
  JOL: [[1, -720]],
  AMO: [[1, -790], [7, -785], [9, -784]],
  OBA: [[1, -587]],
  JON: [[1, -840]],
  MIC: [[1, -743], [2, -740], [3, -726], [5, -720], [6, -710], [7, -700]],
  NAM: [[1, -710]],
  HAB: [[1, -600]],
  ZEP: [[1, -612]],
  HAG: [[1, -520]],
  ZEC: [[1, -520], [8, -517], [9, -510], [12, -500]],
  MAL: [[1, -400]],
  ROM: [[1, 58]],
  '1CO': [[1, 57]],
  '2CO': [[1, 57]],
  GAL: [[1, 56]],
  EPH: [[1, 61]],
  PHP: [[1, 62]],
  COL: [[1, 62]],
  '1TH': [[1, 51]],
  '2TH': [[1, 52]],
  '1TI': [[1, 64]],
  '2TI': [[1, 66]],
  TIT: [[1, 66]],
  PHM: [[1, 62]],
  HEB: [[1, 62]],
  JAS: [[1, 61]],
  '1PE': [[1, 66]],
  '2PE': [[1, 67]],
  '1JN': [[1, 80]],
  '2JN': [[1, 90]],
  '3JN': [[1, 90]],
  JUD: [[1, 66]],
  REV: [[1, 95]],
};

// Only explicit A.M./B.C. headings at verse 1 in The Treasury of Scripture Knowledge.
// For psalms titled "of David" with no heading or one outside his lifetime, use that lifetime.
const psalms: Record<number, number> = {
  1: -444, 2: -1042, 3: -1021, 6: -1034, 7: -1021, 9: -1063, 10: -541, 11: -1062, 16: -1042,
  17: -1062, 18: -1018, 20: -1036, 22: -1042, 24: -1042, 30: -1017, 31: -1061, 32: -1034, 34: -1062,
  35: -1062, 39: -1034, 40: -1034, 42: -1021, 43: -1021, 44: -710, 46: -896, 48: -515, 49: -540,
  51: -1034, 52: -1062, 54: -1061, 55: -1021, 56: -1062, 57: -1061, 59: -1062, 60: -1040, 63: -1061,
  64: -1061, 66: -535, 67: -540, 68: -1042, 70: -1021, 72: -1015, 74: -588, 75: -710, 77: -541, 78: -930,
  79: -588, 80: -541, 81: -515, 82: -896, 83: -588, 84: -535, 85: -536, 87: -536, 88: -1531, 89: -541,
  90: -1490, 92: -540, 94: -588, 96: -1042, 97: -1004, 102: -540, 103: -1034, 105: -1042, 107: -536, 108: -1040,
  109: -1062, 110: -1042, 111: -536, 115: -896, 116: -536, 118: -1042, 119: -444, 123: -541, 125: -536, 129: -534,
  130: -540, 132: -1042, 134: -536, 135: -1004, 137: -541, 139: -1048, 140: -1062, 141: -1058, 142: -1062,
  145: -1015, 146: -515,
};
const davidPsalms = new Set([
  4, 5, 8, 12, 13, 14, 15, 19, 21, 23, 25, 26, 27, 28, 29, 36, 37, 38, 41, 53,
  58, 61, 62, 65, 69, 86, 101, 122, 124, 131, 133, 138, 143, 144,
]);

const ussher = 'James Ussher, The Annals of the World';
const commentary = 'Matthew Henry’s Complete Commentary';
const treasury = 'The Treasury of Scripture Knowledge';

function estimate(source: string, scope: string, note: string, from: number, to = from) {
  const years = from === to ? fmtYear(from)
    : to < 0 ? `${-from}–${-to} BC`
    : from > 0 ? `AD ${from}–${to}`
    : `${fmtYear(from)} – ${fmtYear(to)}`;
  return { source, scope, note, from, to, label: (scope ? scope + ' · ' : '') + 'About ' + years };
}

function narrativeNote(id: string, ch: number) {
  if (id === 'LUK' && ch === 2) return 'The chapter opens with the birth of Jesus, placed around 5 BC. Verse 41 moves ahead to the visit to Jerusalem when Jesus was twelve, around AD 8.';
  if (id === 'MAT' && ch === 1) return 'The date refers to the birth of Jesus in verses 18–25. The genealogy spans many generations.';
  if (id === 'JHN' && ch === 1) return 'This period covers the ministry of John the Baptist and the calling of the first disciples. The opening verses reach back to the beginning.';
  if (id === 'ACT' && ch === 9) return 'Saul’s conversion falls around AD 35. The chapter continues through Peter’s visits to Lydda and Joppa around AD 38.';
  return 'This estimate covers the main events or the wider period of the story. A speech or genealogy can reach back to much earlier times.';
}

export type ChapterDate = ReturnType<typeof estimate>;

export function chapterDate(book: Book, ch: number): ChapterDate | null {
  const { id } = book;
  if (!Number.isInteger(ch) || ch < 1 || ch > book.chapters) return null;
  if (id === 'PSA') {
    if (psalms[ch]) return estimate(treasury, 'Psalm', 'The opening note assigns this year to the psalm. Its precise date is uncertain.', psalms[ch]);
    if (davidPsalms.has(ch)) return estimate(ussher, 'David’s lifetime', 'The KJV title associates this psalm with David. His lifetime gives context only. The year of composition is uncertain.', -1085, -1015);
    return null;
  }
  if (id === 'PRO' && ch >= 25 && ch <= 29) {
    return estimate(ussher, 'Hezekiah’s reign', 'Proverbs 25:1 says Hezekiah’s men copied these proverbs of Solomon. This dates the collection. The sayings themselves are older.', -726, -698);
  }
  if ((id === 'PRO' && ch <= 22) || id === 'ECC' || id === 'SNG') {
    return estimate(ussher, 'Solomon’s reign', 'This book is traditionally associated with Solomon. His reign gives context only. The date of each passage is uncertain.', -1015, -975);
  }

  const period = annals[id]?.findLast(([start]) => start <= ch);
  if (period) return estimate(ussher, '', narrativeNote(id, ch), period[1], period[2]);
  if (id === 'DAN' && (ch === 1 || ch === 5 || ch === 6)) {
    return estimate(ussher, '', narrativeNote(id, ch), ch === 1 ? -607 : -538);
  }
  const heading = henry[id]?.findLast(([start]) => start <= ch);
  if (!heading) return null;
  const [, from, to] = heading;
  if (id === 'REV') return estimate(commentary, 'Vision', 'This is the traditional date of John’s vision. It assigns no year to the fulfillment of the prophecy.', from);
  if (book.t === 'NT') return estimate(commentary, 'Letter', 'This estimates when the letter was written. Events mentioned in the letter may belong to other years.', from);
  if (id === 'JOB') return estimate(commentary, 'Setting', 'The time of Job is especially uncertain. This is one traditional estimate from the commentary’s headings.', from);
  if (id === 'RUT') return estimate(commentary, 'Setting', 'Ruth 1:1 places the story in the days of the judges. This is one proposed year within that period.', from);
  return estimate(commentary, 'Setting', 'The commentary dates the setting of the passage or the giving of the message. Prophecies can describe events far beyond this period.', from, to);
}
