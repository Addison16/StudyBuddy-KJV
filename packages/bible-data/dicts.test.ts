import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { zipSync } from 'fflate';
import { readSwordDictZip } from './sword-ld';
import { fromTei, fromThml, readable, resolveSees, type Report } from './build-dicts';
import { isQuotation, sermonsOf, sermonUrl, textMatches } from './snapshot-spurgeon';
import type { DictArticle } from '../shared/src/types';

const report = (): Report => ({ linked: 0, unresolved: [], chained: 0, corrected: [] });
const u32 = (...n: number[]) => { const b = Buffer.alloc(n.length * 4); n.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };

describe('reading SWORD dictionary modules', () => {
  it('reads RawLD: headword, line break, article', () => {
    const a = Buffer.from('AARON\r\nThe brother of Moses.\0'), b = Buffer.from('ABEL\nThe son of Adam.\0');
    const dat = Buffer.concat([a, b]);
    const idx = Buffer.alloc(12);
    idx.writeUInt32LE(0, 0); idx.writeUInt16LE(a.length, 4);
    idx.writeUInt32LE(a.length, 6); idx.writeUInt16LE(b.length, 10);
    const zip = zipSync({ 'modules/lexdict/rawld/t/t.idx': idx, 'modules/lexdict/rawld/t/t.dat': dat });
    expect(readSwordDictZip(zip, 'modules/lexdict/rawld/t/t')).toEqual([{ key: 'AARON', text: 'The brother of Moses.' }, { key: 'ABEL', text: 'The son of Adam.' }]);
  });
  it('reads zLD: compressed blocks of articles', () => {
    const arts = ['First article.', 'Second.'].map((s) => Buffer.from(s));
    const head = u32(2, 4 + 16, arts[0].length, 4 + 16 + arts[0].length, arts[1].length);
    const block = deflateSync(Buffer.concat([head, ...arts]));
    const zdx = u32(0, block.length);
    const e1 = Buffer.concat([Buffer.from('ONE\r\n'), u32(0, 0)]), e2 = Buffer.concat([Buffer.from('TWO\r\n'), u32(0, 1)]);
    const dat = Buffer.concat([e1, e2]);
    const idx = u32(0, e1.length, e1.length, e2.length);
    const zip = zipSync({ 'm/d.idx': idx, 'm/d.dat': dat, 'm/d.zdx': zdx, 'm/d.zdt': block });
    expect(readSwordDictZip(zip, 'm/d')).toEqual([{ key: 'ONE', text: 'First article.' }, { key: 'TWO', text: 'Second.' }]);
  });
  it('decodes old modules as Windows-1252', () => {
    const dat = Buffer.from([...Buffer.from('X\n'), 0x93, ...Buffer.from('Eli'), 0x94]);
    const idx = Buffer.alloc(6); idx.writeUInt16LE(dat.length, 4);
    expect(readSwordDictZip(zipSync({ 'a.idx': idx, 'a.dat': dat }), 'a', 'windows-1252')[0].text).toBe('“Eli”');
  });
});

describe('converting articles', () => {
  it("puts Easton's continuation references back in their book", () => {
    const r = report();
    const body = fromTei('<p>These occur in <ref osisRef="Bible:Rev.1.8">Rev. 1:8</ref>,<ref osisRef="Bible:Gen.1.11">11</ref>; <ref osisRef="Bible:Gen.21.6">21:6</ref>.</p>', 'Easton', 'A', r);
    expect(body).toEqual([['These occur in ', [3, 'Rev. 1:8', 66001008, 66001008], ',', [3, '11', 66001011, 66001011], '; ', [3, '21:6', 66021006, 66021006], '.']]);
    expect(r.corrected).toHaveLength(2);
  });
  it("keeps Nave's continuation references as marked (a bare number after a semicolon is a chapter)", () => {
    const body = fromTei('<lb/>→ Children of <ref osisRef="1Chr.6.3">1Ch 6:3</ref>; <ref osisRef="1Chr.24">24</ref>', 'Nave', 'AARON', report());
    expect(body).toEqual([['Children of ', [3, '1Ch 6:3', 13006003, 13006003], '; ', [3, '24', 13024001, 13024031]]]);
  });
  it('links "see" references and reads Torrey\'s lists', () => {
    const body = fromThml('- Is by Christ<br /><scripRef>Joh 10:7,9; Ro 5:2</scripRef><br /><br />. See <term>PRAYER</term>', 'ACCESS TO GOD', report());
    expect(body[0]).toEqual(['- Is by Christ Joh ', [3, '10:7', 43010007, 43010007], ',', [3, '9', 43010009, 43010009], '; Ro ', [3, '5:2', 45005002, 45005002]]);
    expect(body[1]).toEqual(['. See ', [4, 'PRAYER', 'PRAYER']]);
  });
  it('points "see" links at an article that exists, or leaves them as text', () => {
    const arts: DictArticle[] = [
      { k: 'RIGHTEOUS', h: 'Righteous', b: [] },
      { k: 'ADOPTION', h: 'Adoption', b: [['See ', [4, 'RIGHTEOUS, UNION OF', 'RIGHTEOUS, UNION OF'], '; ', [4, 'NOWHERE', 'NOWHERE']]] },
    ];
    expect(resolveSees(arts)).toEqual(['ADOPTION → NOWHERE']);
    expect(arts[1].b[0]).toEqual(['See ', [4, 'RIGHTEOUS, UNION OF', 'RIGHTEOUS'], '; ', 'NOWHERE']);
  });
  it('makes headwords readable', () => {
    expect(readable('EMBLEMS OF THE HOLY SPIRIT, THE')).toBe('The Emblems of the Holy Spirit');
    expect(readable("ABRAHAM'S BOSOM")).toBe("Abraham's Bosom");
  });
});

describe("Spurgeon's sermons", () => {
  const xml = `<div1 title="Sermon 1. The Immutability of God" id="i"><scripCom type="Sermon" passage="Malachi 3:6" osisRef="Bible:Mal.3.6" />
    <p class="Body">Delivered on Sabbath Morning, January 7th, 1855, by the</p><p class="Body">REV. C.H. SPURGEON</p><p class="Body">At New Park Street Chapel, Southwark.</p>
    <p class="Body">“I am the Lord, I change not; therefore ye sons of Jacob are not consumed.”—<scripRef passage="Malachi 3:6" osisRef="Bible:Mal.3.6">Malachi 3:6</scripRef></p></div1>
    <div1 title="Index of Scripture References" id="iii"></div1>`;
  it('reads each sermon of a volume: number, title, text and where it was preached', () => {
    const [s, ...rest] = sermonsOf(1, xml);
    expect(rest).toEqual([]);
    expect(s).toMatchObject({ n: 1, title: 'The Immutability of God', texts: [['Malachi 3:6', 'Mal.3.6']], quote: '“I am the Lord, I change not; therefore ye sons of Jacob are not consumed.”' });
    expect(s.delivered).toBe('Delivered on Sabbath Morning, January 7th, 1855, by the REV. C.H. SPURGEON At New Park Street Chapel, Southwark.');
    expect(sermonUrl(s)).toBe('https://ccel.org/ccel/spurgeon/sermons01/sermons01.i.html');
  });
  it('checks a printed text against the verse, modern words and all', () => {
    expect(textMatches('"You are bought with a price."', 'Ye are bought with a price: be not ye the servants of men.')).toBe(true);
    expect(textMatches('"And immediately there fell from his eyes as it had been scales"', 'When they heard these things, they held their peace, and glorified God')).toBe(false);
    expect(isQuotation('Exposition:')).toBe(false);
  });
});
