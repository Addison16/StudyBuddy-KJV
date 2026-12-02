// Upgrading a database made by an earlier version.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';

const dataDir = mkdtempSync(join(tmpdir(), 'sb-migrate-test-'));
process.env.DATA_DIR = dataDir;
process.env.LOG_LEVEL = 'silent';

it('shares studies that were waiting for approval when upgrading to version 3', async () => {
  const { MIGRATIONS, openDb, one, closeDb } = await import('../src/db');
  const file = join(dataDir, 'app.db');

  // A version 2 database with one study waiting for approval and one private study.
  const old = new DatabaseSync(file);
  old.exec(MIGRATIONS[0]);
  old.exec(MIGRATIONS[1]);
  old.exec('PRAGMA user_version = 2');
  old.prepare("INSERT INTO users(id, username, display_name, password_hash, created_at) VALUES('u1', 'sarah', 'Sarah', 'x', 1)").run();
  const study = old.prepare("INSERT INTO studies(id, owner_id, title, depth, visibility, status, current_version, draft, created_at, updated_at) VALUES(?, 'u1', ?, 1, ?, ?, ?, '{}', 1, 1)");
  study.run('waiting', 'Waiting', 'pending', 'published', 1);
  study.run('mine', 'Mine', 'private', 'draft', 0);
  old.close();

  openDb(file);
  expect(one('PRAGMA user_version')).toEqual({ user_version: MIGRATIONS.length });
  expect(one('SELECT visibility FROM studies WHERE id = ?', 'waiting')).toEqual({ visibility: 'public' });
  expect(one('SELECT visibility FROM studies WHERE id = ?', 'mine')).toEqual({ visibility: 'private' });
  expect(one('SELECT must_change_password AS m FROM users WHERE id = ?', 'u1')).toEqual({ m: 0 });
  closeDb();
});
