// Library files sent smaller to browsers that accept gzip. Each is compressed once and kept in memory.
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import type { FastifyReply, FastifyRequest } from 'fastify';

const kept = new Map<string, { mtime: number; bytes: Buffer }>();

/** Sends a file, gzipped when the browser accepts it. Set the content type first. */
export function sendCompressed(req: FastifyRequest, reply: FastifyReply, file: string) {
  const { mtimeMs, size } = statSync(file);
  reply.header('vary', 'accept-encoding');
  if (!/\bgzip\b(?!\s*;\s*q=0(?:\.0*)?\s*(?:,|$))/.test(String(req.headers['accept-encoding'] ?? ''))) {
    reply.header('content-length', String(size));
    return reply.send(createReadStream(file));
  }
  let gz = kept.get(file);
  if (gz?.mtime !== mtimeMs) kept.set(file, (gz = { mtime: mtimeMs, bytes: gzipSync(readFileSync(file)) }));
  reply.header('content-encoding', 'gzip');
  // No content-length: an app opened before this version reads it as the unpacked size and would show a wrong percentage.
  return reply.send(gz!.bytes);
}
