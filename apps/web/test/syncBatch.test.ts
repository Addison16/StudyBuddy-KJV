import { describe, expect, it } from 'vitest';
import { batchLength } from '../src/lib/syncBatch';

describe('sync request size', () => {
  it('counts UTF-8, JSON escaping, separators and the complete envelope', () => {
    const changes = [{ text: '“Come” 🕊' }, { text: 'a\nb"c' }];
    const bytes = Buffer.byteLength(JSON.stringify({ changes }));
    expect(batchLength(changes, bytes)).toBe(2);
    expect(batchLength(changes, bytes - 1)).toBe(1);
  });

  it('can set aside a single oversized change without losing the next one', () => {
    const changes = [{ text: 'a'.repeat(100) }, { text: 'small' }];
    expect(batchLength(changes, 60)).toBe(0);
    expect(batchLength(changes.slice(1), 60)).toBe(1);
  });
});
