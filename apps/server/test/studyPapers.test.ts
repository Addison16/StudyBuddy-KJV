import { afterEach, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { studyPapers } from '@sb/shared';
import { readStudyPaper } from '../src/routes/studyPapers';

afterEach(() => { vi.unstubAllGlobals(); });

it('accepts only the reviewed bytes, even when a publisher sends a different PDF of the same length', async () => {
  const paper = studyPapers[2];
  const sample = Buffer.alloc(paper.bytes, 1);
  const sha256 = createHash('sha256').update(sample).digest('hex');
  const request = vi.fn()
    .mockResolvedValueOnce(new Response(sample))
    .mockResolvedValueOnce(new Response(sample))
    .mockResolvedValueOnce(new Response(sample.subarray(1)))
    .mockResolvedValueOnce(new Response(Buffer.alloc(paper.bytes + 1)))
    .mockResolvedValueOnce(new Response('Missing', { status: 404 }));
  vi.stubGlobal('fetch', request);
  await expect(readStudyPaper({ ...paper, sha256 })).resolves.toEqual(sample);
  expect(request).toHaveBeenCalledWith(paper.url, expect.objectContaining({ redirect: 'error' }));
  await expect(readStudyPaper(paper)).rejects.toThrow('changed');
  await expect(readStudyPaper(paper)).rejects.toThrow('changed');
  await expect(readStudyPaper(paper)).rejects.toThrow('file size');
  await expect(readStudyPaper(paper)).rejects.toThrow('unavailable');
});
