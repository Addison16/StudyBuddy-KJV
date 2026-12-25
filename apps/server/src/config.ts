import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// In development this file lives in apps/server/src; when bundled it lives in apps/server/dist.
const serverRoot = resolve(here, '..');

const truthy = (v?: string) => ['1', 'true', 'yes', 'on'].includes((v ?? '').toLowerCase());

export const config = {
  version: process.env.APP_VERSION ?? '0.5.11',
  port: Number(process.env.PORT ?? 8080),
  host: process.env.HOST ?? '0.0.0.0',
  dataDir: resolve(process.env.DATA_DIR ?? '/data'),
  publicUrl: (process.env.PUBLIC_URL ?? '').replace(/\/+$/, ''),
  trustProxy: truthy(process.env.TRUST_PROXY),
  libraryDir: resolve(process.env.LIBRARY_DIR ?? join(serverRoot, 'library')),
  webDir: resolve(process.env.WEB_DIR ?? join(serverRoot, '../web/dist')),
  backupHour: Number(process.env.BACKUP_HOUR ?? 3),
  backupKeepDays: Number(process.env.BACKUP_KEEP_DAYS ?? 14),
  logLevel: process.env.LOG_LEVEL ?? 'info',
};

export const paths = {
  db: join(config.dataDir, 'app.db'),
  uploads: join(config.dataDir, 'uploads'),
  incoming: join(config.dataDir, 'uploads', '.incoming'),
  backups: join(config.dataDir, 'backups'),
  secret: join(config.dataDir, 'secret.key'),
};

export const hasWeb = () => existsSync(join(config.webDir, 'index.html'));
