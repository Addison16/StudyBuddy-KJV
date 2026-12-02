// Unpacking an imported study file stays within fixed limits.
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { unpackStudyFile } from '../src/routes/studies';

describe('study file import', () => {
  it('reads study.json and attached files, and ignores anything else', () => {
    const zip = zipSync({ 'study.json': strToU8('{"format":1}'), 'files/abc123.png': new Uint8Array([1, 2, 3]), 'other.txt': strToU8('skip me') });
    const entries = unpackStudyFile(zip);
    expect(Object.keys(entries).sort()).toEqual(['files/abc123.png', 'study.json']);
  });

  it('refuses a study.json that unpacks larger than the limit', () => {
    const zip = zipSync({ 'study.json': new Uint8Array(5 * 1024 * 1024) }, { level: 9 });
    expect(zip.length).toBeLessThan(64 * 1024);
    expect(() => unpackStudyFile(zip)).toThrow(/too large/);
  });

  it('refuses a file with too many entries', () => {
    const files: Record<string, Uint8Array> = { 'study.json': strToU8('{}') };
    for (let i = 0; i < 600; i++) files[`files/f${i}.png`] = new Uint8Array([i % 256]);
    expect(() => unpackStudyFile(zipSync(files))).toThrow(/too large/);
  });

  it('refuses something that is not a zip file', () => {
    expect(() => unpackStudyFile(strToU8('not a zip'))).toThrow(/not a study file/);
  });
});
