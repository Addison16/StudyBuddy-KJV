import { createHash } from 'node:crypto';
import { studyPapers } from '@sb/shared';
import type { FastifyInstance } from 'fastify';
import { requireUser } from '../auth';
import { HttpError, notFound } from '../util';

// Only on an explicit request. No arbitrary URLs, redirects, user headers or
// server-side storage. A changed publisher file needs review before use.
export async function readStudyPaper(paper: { url: string; bytes: number; sha256: string }) {
  const response = await fetch(paper.url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok || !response.body) throw new Error('Source unavailable');
  const reader = response.body.getReader();
  const pdf = Buffer.alloc(paper.bytes);
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > paper.bytes) throw new Error('Unexpected file size');
      pdf.set(value, offset);
      offset += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (offset !== paper.bytes || createHash('sha256').update(pdf).digest('hex') !== paper.sha256) {
    throw new Error('The source changed');
  }
  return pdf;
}

export async function studyPaperRoutes(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>('/api/v1/study-papers/:id', {
    config: { rateLimit: { max: 24, timeWindow: '1 minute' } },
  }, async (req, reply) => {
    requireUser(req);
    const paper = studyPapers.find(p => p.id === req.params.id);
    if (!paper) throw notFound('That paper');
    const bytes = await readStudyPaper(paper).catch(() => {
      throw new HttpError(502, 'paper_unavailable', 'Could not verify this PDF. The publisher may have changed it.');
    });
    return reply.header('cache-control', 'private, no-store').type('application/pdf').send(bytes);
  });
}
