import { afterEach, expect, it, vi } from 'vitest';
import { packBytes, savePack, shared } from '../src/lib/db';

const row = { id: 'kjv', sha256: 'hash', bytes: 3, gzip: true, blob: new Blob([new Uint8Array([31, 139, 8])]), savedAt: 1 };

afterEach(() => { vi.restoreAllMocks(); });

it.each(['UnknownError', 'DataCloneError'])('saves readable bytes if WebKit rejects a Blob with %s', async name => {
  const put = vi.spyOn(shared.packs, 'put')
    .mockRejectedValueOnce(new DOMException('Could not store Blob', name))
    .mockResolvedValueOnce(row.id);
  await savePack(row);
  expect(put).toHaveBeenCalledTimes(2);
  expect(put).toHaveBeenNthCalledWith(1, row);
  const retry = put.mock.calls[1][0];
  expect(retry).toEqual({ ...row, blob: expect.any(ArrayBuffer) });
  expect(await packBytes(retry.blob)).toEqual(await packBytes(row.blob));
});

it('reports storage exhaustion without retrying or marking a pack ready', async () => {
  const error = new DOMException('Full', 'QuotaExceededError');
  const put = vi.spyOn(shared.packs, 'put').mockRejectedValue(error);
  await expect(savePack(row)).rejects.toBe(error);
  expect(put).toHaveBeenCalledTimes(1);
});
