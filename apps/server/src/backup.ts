import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { config, paths } from './config';
import { getDb, run } from './db';
import { now } from './util';

export function listBackups() {
  mkdirSync(paths.backups, { recursive: true });
  return readdirSync(paths.backups)
    .filter((f) => f.endsWith('.db'))
    .map((name) => {
      const st = statSync(join(paths.backups, name));
      return { name, size: st.size, createdAt: st.mtimeMs };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** A consistent copy of app.db, taken while the app keeps running. */
export function createBackup(label = 'nightly'): string {
  mkdirSync(paths.backups, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const name = `app-${label}-${stamp}.db`;
  getDb().exec(`VACUUM INTO '${join(paths.backups, name).replace(/'/g, "''")}'`);
  run('INSERT INTO audit_log(at, actor_id, actor_name, action, detail) VALUES(?, NULL, NULL, ?, ?)', now(), 'backup.created', JSON.stringify({ name }));
  return name;
}

export function pruneBackups() {
  const cutoff = now() - config.backupKeepDays * 24 * 60 * 60 * 1000;
  for (const b of listBackups()) {
    if (b.createdAt < cutoff && !b.name.includes('manual')) rmSync(join(paths.backups, b.name), { force: true });
  }
}

let lastDay = '';
export function startBackupSchedule(log: (m: string) => void) {
  const tick = () => {
    const d = new Date();
    const day = d.toDateString();
    if (d.getHours() === config.backupHour && day !== lastDay) {
      lastDay = day;
      try {
        const name = createBackup('nightly');
        pruneBackups();
        log(`Nightly backup written: ${name}`);
      } catch (e) {
        log(`Nightly backup failed: ${(e as Error).message}`);
      }
    }
  };
  setInterval(tick, 10 * 60 * 1000).unref();
  tick();
}
