import { describe, expect, it } from 'vitest';
import { NoteBuilder, parseMySwordHref, parseOsisRef, treasuryList } from './notes-lib';
import { locate, plainOf, replaceText, setFlag } from './tokens';
import type { Token } from '../shared/src/types';

const refs = (nb: NoteBuilder) => nb.done().flat().filter((r) => Array.isArray(r) && r[0] === 3).map((r) => [r[1], r[2], r[3]]);

describe('Treasury reference lists', () => {
  it('reads bare verses in the context chapter, then follows books and chapters', () => {
    const nb = new NoteBuilder();
    treasuryList(nb, '15; Mt 9:13; 1Ti 1:15,16; 2Co 5:19-21; 8:9', 43, 3);
    expect(refs(nb)).toEqual([
      ['15', 43003015, 43003015],
      ['9:13', 40009013, 40009013],
      ['1:15', 54001015, 54001015],
      ['16', 54001016, 54001016],
      ['5:19-21', 47005019, 47005021],
      ['8:9', 47008009, 47008009],
    ]);
    expect(nb.refs.unresolved).toEqual([]);
  });
  it('keeps the words around the references and never reads "Gr" as a book', () => {
    const nb = new NoteBuilder();
    treasuryList(nb, 'Gr. 3; Ge 1:1', 1, 1);
    expect(refs(nb).map((r) => r[1])).toEqual([1001003, 1001001]);
  });
  it('leaves a reference to a verse that does not exist as plain text', () => {
    const nb = new NoteBuilder();
    treasuryList(nb, 'Phm 2:10', 57, 1);
    expect(refs(nb)).toEqual([]);
    expect(nb.refs.unresolved.length).toBe(1);
  });
});

describe('OSIS and MySword references', () => {
  it('reads the forms the sources use', () => {
    expect(parseOsisRef('mr 2:22')).toEqual([41002022, 41002022]);
    expect(parseOsisRef('1John.5.20')).toEqual([62005020, 62005020]);
    expect(parseOsisRef('Jer.1.4-Jer.1.10')).toEqual([24001004, 24001010]);
    expect(parseOsisRef('Scofield:Ro 5:12')).toEqual([45005012, 45005012]);
    expect(parseOsisRef('ge 1')).toEqual([1001001, 1001031]);
    expect(parseMySwordHref('#b47.5.19-47.5.21')).toEqual([47005019, 47005021]);
    expect(parseMySwordHref('#b57.2.10')).toBeNull();
  });
});

describe('KJV corrections on tokens', () => {
  it('joins a split word without losing either Strong\'s number', () => {
    const t: Token[] = ['we ', ['can', 'G1410', 0], ' ', ['not', 'G3756', 0], ' deny'];
    const { start, end } = locate(plainOf(t), '{can not}');
    replaceText(t, start, end, 'cannot');
    expect(plainOf(t)).toBe('we cannot deny');
    expect(t.filter((x) => typeof x !== 'string').map((x) => (x as [string, string, number])[1])).toEqual(['G1410', 'G3756']);
  });
  it('sets italics on exactly the words named', () => {
    const t: Token[] = ['give it unto ', ['Eleazar', 'H499', 0]];
    const { start, end } = locate(plainOf(t), 'give {it} unto');
    setFlag(t, start, end, 1, true);
    expect(t).toEqual(['give ', ['it', '', 1], ' unto ', ['Eleazar', 'H499', 0]]);
  });
  it('refuses a place that is missing or not unique', () => {
    expect(() => locate('the LORD and the LORD', '{the LORD}')).toThrow(/more than once/);
    expect(() => locate('In the beginning', '{the end}')).toThrow(/not in the verse/);
  });
});
