import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { config, paths } from './config';

export type Row = Record<string, unknown>;

let db: DatabaseSync;
const cache = new Map<string, StatementSync>();

export const MIGRATIONS: string[] = [
  // 1: the first schema
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    trusted INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    avatar_file_id TEXT,
    storage_limit_mb INTEGER,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER
  );
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    user_agent TEXT,
    ip TEXT
  );
  CREATE INDEX sessions_user ON sessions(user_id);
  CREATE TABLE invites (
    code TEXT PRIMARY KEY,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER,
    max_uses INTEGER,
    uses INTEGER NOT NULL DEFAULT 0,
    note TEXT,
    revoked INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    used_at INTEGER
  );
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE records (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    collection TEXT NOT NULL,
    id TEXT NOT NULL,
    data TEXT,
    deleted INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    seq INTEGER NOT NULL,
    last_change_id TEXT,
    PRIMARY KEY (user_id, collection, id)
  );
  CREATE INDEX records_seq ON records(user_id, seq);
  CREATE TABLE user_seq (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL
  );
  CREATE TABLE studies (
    id TEXT PRIMARY KEY,
    owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    depth INTEGER NOT NULL,
    visibility TEXT NOT NULL DEFAULT 'private',
    status TEXT NOT NULL DEFAULT 'draft',
    current_version INTEGER NOT NULL DEFAULT 0,
    draft TEXT NOT NULL,
    copied_from TEXT,
    review TEXT NOT NULL DEFAULT 'draft',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX studies_owner ON studies(owner_id);
  CREATE TABLE study_versions (
    study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    data TEXT NOT NULL,
    published_at INTEGER NOT NULL,
    PRIMARY KEY (study_id, version)
  );
  CREATE TABLE answers (
    id TEXT PRIMARY KEY,
    author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    data TEXT NOT NULL,
    published INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE files (
    id TEXT PRIMARY KEY,
    owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    upload_id TEXT UNIQUE,
    purpose TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    name TEXT,
    path TEXT NOT NULL,
    visibility TEXT NOT NULL DEFAULT 'owner',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE uploads (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    length INTEGER NOT NULL,
    offset INTEGER NOT NULL DEFAULT 0,
    metadata TEXT,
    created_at INTEGER NOT NULL,
    finished_at INTEGER,
    file_id TEXT,
    error TEXT
  );
  CREATE TABLE ai_providers (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    base_url TEXT,
    key_enc TEXT,
    key_last4 TEXT,
    default_model TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE ai_chats (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    context TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE ai_messages (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES ai_chats(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    meta TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE ai_usage (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    requests INTEGER NOT NULL DEFAULT 0,
    tokens_in INTEGER NOT NULL DEFAULT 0,
    tokens_out INTEGER NOT NULL DEFAULT 0,
    shared INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day)
  );
  CREATE TABLE oauth_states (
    state TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    verifier TEXT NOT NULL,
    scope TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    actor_id TEXT,
    actor_name TEXT,
    action TEXT NOT NULL,
    detail TEXT
  );
  `,
  // 2: the newest deletion record each person has had pruned, so a device that was away longer can be told to start over.
  `ALTER TABLE user_seq ADD COLUMN pruned_seq INTEGER NOT NULL DEFAULT 0;`,
  // 3: passwords an admin set that must be changed at next sign-in, taking teaching down with a reason, and notes to people.
  // Shared studies no longer wait for approval, so any still waiting go up now and show on the review board.
  `
  UPDATE studies SET visibility = 'public' WHERE visibility = 'pending';
  ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE studies ADD COLUMN takedown TEXT;
  ALTER TABLE answers ADD COLUMN takedown TEXT;
  CREATE TABLE notices (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT,
    created_at INTEGER NOT NULL,
    read_at INTEGER
  );
  CREATE INDEX notices_user ON notices(user_id, created_at);
  `,
  // The group page: one shared goal at a time, counted in chapters, the people who joined, and a number kept for those who left.
  `
  CREATE TABLE group_goals (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    target INTEGER NOT NULL,
    start_day TEXT NOT NULL,
    end_day TEXT,
    carried INTEGER NOT NULL DEFAULT 0,
    reached_day TEXT,
    credits TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    closed_at INTEGER
  );
  CREATE TABLE group_members (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    joined_at INTEGER NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    points_seq INTEGER NOT NULL DEFAULT 0,
    counted INTEGER NOT NULL DEFAULT 0
  );
  -- One number for each person who left the open goal with chapters counted, so joining again cannot count them twice.
  -- Never sent to anyone. Deleted when they join again, when the goal is replaced or ended, and with the account.
  CREATE TABLE group_left (
    goal_id TEXT NOT NULL REFERENCES group_goals(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    counted INTEGER NOT NULL,
    PRIMARY KEY (goal_id, user_id)
  );
  `,
  // Prayer requests shared with the group page. Only people who joined the page see them, and only while their writer is a member.
  `
  CREATE TABLE group_prayers (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    ref TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    answered_at INTEGER,
    answer TEXT
  );
  CREATE INDEX group_prayers_user ON group_prayers(user_id);
  CREATE TABLE group_prayed (
    prayer_id TEXT NOT NULL REFERENCES group_prayers(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    PRIMARY KEY (prayer_id, user_id, day)
  );
  `,
  // Reading reminders by email, only for people who turn them on. last_day stops a second one the same day.
  `
  CREATE TABLE email_prefs (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    reminders INTEGER NOT NULL DEFAULT 0,
    hour INTEGER NOT NULL DEFAULT 19,
    tz TEXT NOT NULL DEFAULT 'UTC',
    last_day TEXT
  );
  `,
  // A personal ChatGPT plan is never a shared provider. Keep its history separate.
  `
  CREATE TABLE chatgpt_host (id INTEGER PRIMARY KEY CHECK(id = 1), host TEXT NOT NULL);
  CREATE TABLE chatgpt_accounts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile TEXT NOT NULL,
    credentials TEXT,
    active INTEGER NOT NULL DEFAULT 0,
    welcomed INTEGER NOT NULL DEFAULT 0
  );
  CREATE UNIQUE INDEX chatgpt_active ON chatgpt_accounts(user_id) WHERE active = 1;
  ALTER TABLE ai_chats ADD COLUMN chatgpt_id TEXT REFERENCES chatgpt_accounts(id) ON DELETE CASCADE;
  CREATE INDEX chatgpt_history ON ai_chats(user_id,chatgpt_id,updated_at DESC);
  `,
  // Which connection a chat belongs to, so reopening it never sends it to a different service unasked.
  // Chats from before this stay empty and take the connection they are next continued with.
  `ALTER TABLE ai_chats ADD COLUMN provider_id TEXT;`,
];

export function openDb(file = paths.db): DatabaseSync {
  mkdirSync(config.dataDir, { recursive: true });
  const fresh = !existsSync(file);
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
  const current = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  if (current < MIGRATIONS.length) {
    if (!fresh && current > 0) backupBeforeMigrate(current);
    for (let v = current; v < MIGRATIONS.length; v++) {
      db.exec('BEGIN');
      try {
        db.exec(MIGRATIONS[v]);
        db.exec(`PRAGMA user_version = ${v + 1}`);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    }
  }
  return db;
}

function backupBeforeMigrate(fromVersion: number) {
  mkdirSync(paths.backups, { recursive: true });
  const name = `app-before-v${fromVersion + 1}-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
  db.exec(`VACUUM INTO '${paths.backups}/${name}'`);
}

export function getDb(): DatabaseSync {
  return db;
}

function stmt(sql: string): StatementSync {
  let s = cache.get(sql);
  if (!s) {
    s = db.prepare(sql);
    cache.set(sql, s);
  }
  return s;
}

const clean = (params: unknown[]): SQLInputValue[] =>
  params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? (p ? 1 : 0) : (p as SQLInputValue)));

export function all<T = Row>(sql: string, ...params: unknown[]): T[] {
  return stmt(sql).all(...clean(params)) as T[];
}

export function one<T = Row>(sql: string, ...params: unknown[]): T | undefined {
  return stmt(sql).get(...clean(params)) as T | undefined;
}

export function run(sql: string, ...params: unknown[]): { changes: number; lastInsertRowid: number | bigint } {
  return stmt(sql).run(...clean(params)) as { changes: number; lastInsertRowid: number | bigint };
}

let depth = 0;
export function tx<T>(fn: () => T): T {
  if (depth > 0) return fn();
  depth++;
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    depth--;
  }
}

export function closeDb() {
  cache.clear();
  db?.close();
}
