// Everything a person makes lives first on their device, in a database of their own, and is copied to the server.
import Dexie, { type Table } from 'dexie';
import type { Collection } from '@sb/shared';

export interface LocalRecord {
  collection: Collection;
  id: string;
  data: Record<string, any> | null;
  deleted: 0 | 1;
  version: number;
  updatedAt: number;
}

export interface OutboxEntry {
  key: string; // collection/id
  collection: Collection;
  id: string;
  data: Record<string, any> | null;
  deleted: boolean;
  baseVersion: number;
  updatedAt: number;
  changeId: string;
  /** Set when the server refused this change, such as a note too large to store. Editing the record again clears it. */
  failed?: string;
}

export interface PackRow {
  id: string;
  sha256: string;
  bytes: number;
  gzip: boolean;
  blob: Blob | ArrayBuffer;
  savedAt: number;
}

export interface UploadRow {
  id: string;
  name: string;
  size: number;
  type: string;
  purpose: string;
  blob: Blob;
  tusUrl?: string;
  fileId?: string;
  status: 'queued' | 'uploading' | 'paused' | 'done' | 'error';
  sent: number;
  error?: string;
  createdAt: number;
}

export class UserDb extends Dexie {
  records!: Table<LocalRecord, [string, string]>;
  outbox!: Table<OutboxEntry, string>;
  meta!: Table<{ key: string; value: any }, string>;
  uploads!: Table<UploadRow, string>;
  constructor(userId: string) {
    super(`sb-user-${userId}`);
    this.version(1).stores({
      records: '[collection+id], collection, updatedAt',
      outbox: 'key, updatedAt',
      meta: 'key',
      uploads: 'id, status, createdAt',
    });
  }
}

/** Downloads shared by everyone on this device: the Bible text and the study library. */
class SharedDb extends Dexie {
  packs!: Table<PackRow, string>;
  constructor() {
    super('sb-shared');
    this.version(1).stores({ packs: 'id' });
  }
}

export const shared = new SharedDb();

// Some WebKit sessions support IndexedDB but reject Blob values. Retry with the
// same bytes, keeping existing offline downloads readable without a migration.
export async function savePack(row: PackRow & { blob: Blob }) {
  try {
    await shared.packs.put(row);
  } catch (error) {
    const name = (error as Error).name;
    if (name !== 'UnknownError' && name !== 'DataCloneError') throw error;
    await shared.packs.put({ ...row, blob: await row.blob.arrayBuffer() });
  }
}

export async function packBytes(blob: PackRow['blob']) {
  return new Uint8Array(blob instanceof Blob ? await blob.arrayBuffer() : blob);
}

let current: UserDb | null = null;
export function openUserDb(userId: string): UserDb {
  if (current && current.name === `sb-user-${userId}`) return current;
  current?.close();
  current = new UserDb(userId);
  return current;
}
export function userDb(): UserDb {
  if (!current) throw new Error('Not signed in');
  return current;
}
export function hasUserDb() {
  return !!current;
}
