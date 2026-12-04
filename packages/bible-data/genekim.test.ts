import { describe, expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import { zipSync } from 'fflate';
import { categoryPlace, fromPostHtml, titlePassage } from './genekim';
import { contentSha256 } from './content-sha';
import { NoteBuilder, parseMySwordHref } from './notes-lib';
import { textWithRefs } from './genekim';

describe('the passage a Gene Kim post title names', () => {
  it('reads the usual forms', () => {
    expect(titlePassage('Behemoth, Star Wars, Leviathan & Celestial Court (Revelation 12:7-10)')).toEqual({ spans: [[66012007, 66012010]], label: 'Revelation 12:7-10' });
    expect(titlePassage('Why The Rapture Will SHOCK Many Christians (Rev. 3:10-11)')?.label).toBe('Revelation 3:10-11');
    expect(titlePassage('Why Does The Bible Say “God of Jesus”? (Ephesians 1: 15-17)')?.spans).toEqual([[49001015, 49001017]]);
    expect(titlePassage('Exposing the REAL Synagogue of Satan (Rev. 2:9b)')?.spans).toEqual([[66002009, 66002009]]);
    expect(titlePassage('What are the seven stars in revelation? (Rev. 1:19 20)')?.label).toBe('Revelation 1:19-20');
  });
  it('splits a passage that runs into the next chapter, one span per chapter', () => {
    expect(titlePassage('No Tears In Heaven…IS NOT TRUE! You Will Weep (Rev. 7:15-8:1)')?.spans).toEqual([[66007015, 66007017], [66008001, 66008001]]);
    expect(titlePassage('Answering Number 666, 144,000 and 24 Elders (Revelation 13:18,14:1-3)')?.spans).toEqual([[66013018, 66013018], [66014001, 66014003]]);
  });
  it('finds none where the title names none', () => {
    expect(titlePassage('Satan Has a Son')).toBeNull();
    expect(titlePassage('Three Secrets to Master the Book of Revelation')).toBeNull();
  });
  it('places an untitled post by the site category', () => {
    expect(categoryPlace(['commentary', 'revelation', 'revelation-19'])).toEqual({ book: 66, chapter: 19 });
    expect(categoryPlace(['commentary', 'revelation'])).toEqual({ book: 66, chapter: 0 });
    expect(categoryPlace(['commentary'])).toBeNull();
  });
});

describe('a Gene Kim post as a note', () => {
  it('keeps every word, links the verses he names, and makes headings bold', () => {
    const { body } = fromPostHtml('<div><h2>The dragon</h2><blockquote><p><strong><em>Revelation 12:9: </em></strong><em>“And the great dragon was cast out”</em></p></blockquote><p>See Psalm 74:14 and 1 John 3:8.</p><iframe src="https://www.youtube.com/embed/x"></iframe></div>');
    expect(body[0]).toEqual([[2, 'The dragon']]);
    expect(body[1][0]).toEqual([3, 'Revelation 12:9', 66012009, 66012009]);
    const refs = body[2].filter((r) => Array.isArray(r) && r[0] === 3);
    expect(refs).toEqual([[3, 'Psalm 74:14', 19074014, 19074014], [3, '1 John 3:8', 62003008, 62003008]]);
  });
  it('leaves a reference to a verse that does not exist as text', () => {
    const nb = new NoteBuilder();
    textWithRefs(nb, 'Revelation 23:1 is not a verse.');
    expect(nb.done()).toEqual([['Revelation 23:1 is not a verse.']]);
  });
});

describe('MySword chapter links', () => {
  it('reads verse 0 as the whole chapter', () => {
    expect(parseMySwordHref('#b1.3.0')).toEqual([1003001, 1003024]);
    expect(parseMySwordHref('#b1.51.0')).toBeNull();
  });
});

describe('the checksum of what is inside a download', () => {
  it('is the same for a re-packed zip or gzip with the same files', () => {
    const files = { 'modules/x/ot.bzz': new Uint8Array([1, 2, 3]), 'mods.d/x.conf': new TextEncoder().encode('[X]') };
    const a = zipSync(files, { level: 0 }), b = zipSync(files, { level: 9, mtime: new Date(2030, 1, 1) });
    expect(a).not.toEqual(b);
    expect(contentSha256('X.zip', a, 'modules/x/')).toBe(contentSha256('X.zip', b, 'modules/x/'));
    const changed = zipSync({ ...files, 'modules/x/ot.bzz': new Uint8Array([1, 2, 4]) });
    expect(contentSha256('X.zip', changed, 'modules/x/')).not.toBe(contentSha256('X.zip', a, 'modules/x/'));
    expect(contentSha256('t.gz', gzipSync(Buffer.from('abc'), { level: 1 }))).toBe(contentSha256('t.gz', gzipSync(Buffer.from('abc'), { level: 9 })));
  });
});
