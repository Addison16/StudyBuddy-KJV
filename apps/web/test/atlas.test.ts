import { describe, expect, it } from 'vitest';
import { isValidVerse, parseRef } from '@sb/shared';
import { axis, civil, collection, extended, extent, kingdoms, periods } from '../src/atlas/chronology';
import { byName, flood, lifeEnd, lives, luke, matthew, overlap, peopleNamed, personById } from '../src/atlas/family';
import { questions } from '../src/atlas/Evidence';
import { matchesRecord, shelves } from '../src/lib/witnesses';
import { documents } from '../src/lib/history';

describe('the history chart', () => {
  it('uses a continuous scale with no year zero between BC and AD', () => {
    for (let year = -4004; year <= 2026; year++) if (year) expect(civil(axis(year))).toBe(year);
    expect(axis(1) - axis(-1)).toBe(1);
    expect(extent(2026)).toBe(6029);
    expect(periods.every(([year, end], i) => end > year && (!i || year >= periods[i - 1][0]))).toBe(true);
    expect(kingdoms.every(r => r.href.startsWith('https://www.metmuseum.org/'))).toBe(true);
  });

  it('keeps the alternate chronology distinct, validates references and handles ISO BC dates', () => {
    expect(extended).toHaveLength(501);
    expect(new Set(extended.map(e => e.id)).size).toBe(extended.length);
    for (const e of extended) {
      expect(e.year).not.toBe(0);
      expect(parseRef(e.ref)?.start, e.title + ' · ' + e.ref).toBe(e.start);
    }
    expect(extended[0].year).toBe(-4004);
    expect(extended.find(e => e.title === 'Crucifixion and Burial')?.year).toBe(30);
  });

  it('has individual museum links and keeps assigned dates distinct from inscribed or printed ones', () => {
    expect(documents).toHaveLength(89);
    expect(collection).toHaveLength(433);
    expect(new Set(collection.map(e => e.href)).size).toBe(collection.length);
    for (const e of collection) {
      expect(e.year).not.toBe(0);
      expect(e.href).toBe('https://www.metmuseum.org/art/collection/search/' + e.object);
      if (e.ref) expect(parseRef(e.ref)).not.toBeNull();
      if (e.method === 'Dated record') expect(e.date).toMatch(/^dated /);
      expect(['Estimated', 'Dated record', 'Printed date', 'Conflicting dates']).toContain(e.method);
    }
    expect(collection.find(r => r.object === 449212)?.year).toBe(1092);
    expect(collection.find(r => r.object === 466569)?.method).toBe('Printed date');
    expect(collection.find(r => r.object === 321524)?.year).toBe(-604);
    expect(collection.some(r => r.object === 327069 || r.object === 327384)).toBe(false);
  });
  it('orders all museum records within their public date labels and flags the contradictory conversion', () => {
    for (const e of collection) {
      const century = e.date.match(/\b(\d{1,2})(?:st|nd|rd|th)\b/);
      const first = (e.date.split('(')[0].split(/AH(?: \d+)?\//).at(-1) ?? '').match(/\b(\d{3,4})\b/);
      if (first) {
        expect(e.year, e.date).toBe(Number(first[1]) * (/B\.?C/.test(e.date) ? -1 : 1));
      } else if (century) {
        expect(Math.ceil(e.year / 100), e.date).toBe(Number(century[1]));
        if (/^first half/.test(e.date)) expect(e.year % 100).toBeLessThanOrEqual(50);
      } else {
        expect(e.date).toBe('late 1100s');
        expect(e.year).toBe(1175);
      }
    }
    expect(collection.find(r => r.object === 763940)?.method).toBe('Conflicting dates');
    expect(collection.find(r => r.object === 449111)?.year).toBe(901);
    expect(collection.find(r => r.object === 449695)?.year).toBe(993);
  });
  it('validates every curated date, destination, KJV passage and collection', () => {
    expect(new Set(documents.map(e => e.title)).size).toBe(documents.length);
    for (const d of documents) {
      expect(d.year, d.title).not.toBe(0);
      expect(d.date, d.title).toMatch(/BC|AD/);
      expect(new URL(d.href).protocol).toBe('https:');
      if (d.alternate) expect(new URL(d.alternate.href).protocol).toBe('https:');
      if (d.ref) expect(parseRef(d.ref), d.title + ' · ' + d.ref).not.toBeNull();
      if (d.method === 'Printed date') expect(d.date).toContain('AD ' + d.year);
    }
    expect(shelves.map(s => documents.filter(d => d.shelves?.includes(s.id)).length)).toEqual([18,17,27,21,9]);
  });
  it('can find scrolls, Greek editions, names and resurrection testimony independent of case or spelling', () => {
    const find = (q: string) => documents.filter(e => matchesRecord(e, q));
    for (const q of ['Dead See Scrolls', 'DSS', 'Qumran']) expect(find(q)).toHaveLength(18);
    for (const q of ['TR', 'textua recepticous', 'Textus Receptus', 'Received Text']) expect(find(q)).toHaveLength(17);
    expect(find('TR 1633').some(d => d.year === 1633)).toBe(true);
    expect(find('DSS Isaiah').some(d => d.title.includes('Great Isaiah'))).toBe(true);
    expect(find('Papyrus 46')[0]).toMatchObject({year:200,kind:'Surviving copy'});
    expect(find('risen').some(d => d.ref === '1 Corinthians 15:3-8' && d.kind === 'Composition' && d.year === 55)).toBe(true);
    expect(find('Jesus Christ').some(d => d.title.includes('Megiddo'))).toBe(true);
    expect(find('resurrection').some(d => /Tacitus|Josephus|Megiddo|4Q521/.test(d.title))).toBe(false);
  });
  it('dates the Han sighting and links its proposed explanation and the competing analysis', () => {
    const entry = documents.find(d => matchesRecord(d, 'Han Shu'))!;
    expect(entry).toMatchObject({
      year: -5, kind: 'Recorded sighting', method: 'Dated record', shelves: ['jesus'],
      ref: 'Matthew 2:9', answerId: 'star-of-bethlehem',
    });
    for (const term of ['Star of Bethlehem', 'broom star', '5 BC comet', 'Mark Matney', 'Matthew 2:9']) {
      expect(matchesRecord(entry, term), term).toBe(true);
    }
    const study = questions.find(q => 'answerId' in q && q.answerId === entry.answerId)!;
    expect(study.refs).toContain('Matthew 2:9-11');
    expect(study.witnesses.map(([, url]) => url)).toEqual(expect.arrayContaining([
      entry.href, entry.alternate?.href, 'https://www.nature.com/articles/s40494-026-03127-w',
    ]));
    expect(matchesRecord(entry, study.term)).toBe(true);
  });
  it('connects the disputed Pilate passage to both studies and keeps it separate from James', () => {
    const find = (q: string) => documents.filter(d => matchesRecord(d, q));
    const [passage] = find('Testimonium Flavianum');
    expect(passage).toMatchObject({
      date: 'AD 93–94', kind: 'Composition', shelves: ['jesus'], ref: 'John 19:13-18',
      href: 'https://www.posenlibrary.com/entry/testimonium-flavianum-josephus',
    });
    expect(passage.detail).toMatch(/debate/i);
    for (const q of ['Josephus 18.63-64', 'Antiquities 18.63–64', 'Jesus crucified under Pilot', 'Pontius Pilate']) {
      expect(find(q), q).toContain(passage);
    }
    const [james] = find('Josephus 20.200');
    expect(james.ref).toBe('Galatians 1:19');
    expect(james.href).not.toBe(passage.href);
    const links = (term: string) => questions.find(q => q.term === term)?.witnesses.map(([, url]) => url);
    expect(links('Pilate')).toEqual(expect.arrayContaining([passage.href, passage.alternate?.href]));
    expect(links('Megiddo')).toEqual(expect.arrayContaining([passage.href, james.href]));
  });
  it('can find related sources for every study question', () => {
    for (const q of questions) {
      expect(q.refs.every(r => parseRef(r))).toBe(true);
      expect(q.witnesses.every(([, href]) => new URL(href).protocol === 'https:')).toBe(true);
      expect([...documents, ...collection].some(d => (d.title + d.detail).includes(q.term)), q.term).toBe(true);
    }
  });
});

describe('Bible families', () => {
  it('links only to real people and KJV verses', () => {
    expect(byName).toHaveLength(3066);
    expect(personById.size).toBe(byName.length);
    for (const p of byName) {
      expect(p.refs.length && p.refs.every(v => isValidVerse(v)), p.title).toBeTruthy();
      expect([...p.fathers, ...p.mothers, ...p.children, ...p.partners].every(id => id !== p.id && personById.has(id)), p.title).toBe(true);
    }
    expect(peopleNamed('Abram')[0].id).toBe(58);
    expect(personById.get(682)?.children).toContain(1710);
    expect(personById.get(1938)?.fathers).toEqual([]);
  });
  it('keeps Matthew’s and Luke’s separate lines in their own spellings', () => {
    expect(matthew.map(x => x.name).slice(0, 3)).toEqual(['Abraham','Isaac','Jacob']);
    expect(luke[0].name).toBe('Adam');
    for (const list of [luke, matthew]) {
      expect(list.at(-1)?.name).toBe('Jesus');
      expect(list.every(p => parseRef(p.ref))).toBe(true);
      expect(list[list.findIndex(p => p.name === 'David') + 1].name).toBe(list === matthew ? 'Solomon' : 'Nathan');
    }
    expect(luke.filter(p => p.name === 'Cainan')).toHaveLength(2);
  });
  it('calculates whole-year overlap independently of a BC chronology', () => {
    expect(lives.every(p => parseRef(p.ref))).toBe(true);
    expect(flood).toBe(1656);
    expect(lifeEnd).toBe(2369);
    expect(overlap(lives[0], lives[9])).toBe(0);
    expect(overlap(lives[0], lives[7])).toBe(243);
    expect(overlap(lives[7], lives[9])).toBe(600);
    expect(overlap(lives[8], lives[0])).toBe(56);
  });
});
