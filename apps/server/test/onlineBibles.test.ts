import { afterEach, describe, expect, it, vi } from 'vitest';
import { BOOK_BY_ID } from '@sb/shared';
import { enabledEditions, netChapter, readOnlineChapter } from '../src/onlineBibles';

const book = BOOK_BY_ID['2CH'];
const row = { bookname: '2 Chronicles', chapter: '22', verse: '2', text: 'Sample two' };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('streamed chapters', () => {
  it('rejects unauthorized editions and invalid requests before contacting any provider', async () => {
    vi.stubEnv('API_BIBLE_KEY', '');
    vi.stubGlobal('fetch', vi.fn());
    expect(enabledEditions()).toEqual([]);
    for (const id of ['nasb2020', 'nkjv', 'lsb', 'nrsvue', 'anything']) {
      await expect(readOnlineChapter(id, '2CH', 22)).rejects.toMatchObject({ status: 403 });
    }
    await expect(readOnlineChapter('net', '2CH', 37)).rejects.toMatchObject({ status: 400 });
    await expect(readOnlineChapter('net', 'XXX', 1)).rejects.toMatchObject({ status: 400 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('requests just one NET chapter and rejects wrong book, chapter and duplicate verses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([row])));
    const data = await readOnlineChapter('net', '2CH', 22);
    expect(fetch).toHaveBeenCalledWith('https://labs.bible.org/api/?passage=2%20Chronicles%2022&type=json&formatting=plain',
      expect.objectContaining({ headers: {}, redirect: 'error' }));
    expect(data.chapter.v[0].t).toEqual([]);
    expect(data.chapter.v[1].t).toEqual(['Sample two']);
    expect(() => netChapter([row, row], book, 22)).toThrow();
    expect(() => netChapter([row], BOOK_BY_ID['2KI'], 22)).toThrow();
    expect(() => netChapter([row], book, 21)).toThrow();
  });

  it.each([['nasb1995', 'b8ee27bcd1cae43a-01'], ['nasb2020', 'a761ca71e0b3ddcf-01'], ['nkjv', '63097d2a0a2f7db3-01']])(
    'reads authorized %s and preserves text, copyright and reporting metadata', async (id, bibleId) => {
      vi.stubEnv('API_BIBLE_KEY', 'fake-secret');
      vi.stubEnv('API_BIBLE_EDITIONS', id + ',other');
      expect(enabledEditions()).toEqual([id]);
      const data = {
        bibleId, id: '2CH.22', copyright: 'Example copyright', content: [{ type: 'tag', name: 'para', items: [
          { type: 'tag', name: 'verse', attrs: { number: '2' }, items: [{ type: 'text', text: '2' }] },
          { type: 'text', attrs: { verseId: '2CH.22.2' }, text: 'Sample ' },
          { type: 'tag', name: 'char', items: [{ type: 'text', attrs: { verseId: '2CH.22.2' }, text: 'two' }] },
        ] }],
      };
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ data, meta: { fumsToken: 'token' } }))
        .mockResolvedValueOnce(Response.json({ data })).mockResolvedValueOnce(Response.json({ data: { ...data, id: '2CH.23' }, meta: { fumsToken: 'token' } })));
      const response = await readOnlineChapter(id, '2CH', 22);
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/' + bibleId + '/chapters/2CH.22?'),
        expect.objectContaining({ headers: { 'api-key': 'fake-secret' }, redirect: 'error' }));
      expect(response.chapter.v[1].t).toEqual(['Sample two']);
      expect(response.credit).toBe('Example copyright');
      expect(response.fumsToken).toBe('token');
      expect(JSON.stringify(response)).not.toContain('fake-secret');
      await expect(readOnlineChapter(id, '2CH', 22)).rejects.toMatchObject({ status: 502 });
      await expect(readOnlineChapter(id, '2CH', 22)).rejects.toMatchObject({ status: 502 });
    });
});
