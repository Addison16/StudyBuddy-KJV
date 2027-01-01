import Fastify, { LogController, type FastifyError } from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { config, hasWeb } from './config';
import { closeDb, one, openDb } from './db';
import { loadLibrary } from './library';
import { registerAuth, createResetToken } from './auth';
import { HttpError, serverSecret } from './util';
import { mailNeedsPublicUrl, mailOn, sendReminders } from './mail';
import { accountRoutes } from './routes/account';
import { adminRoutes } from './routes/admin';
import { aiRoutes } from './routes/ai';
import { answerRoutes } from './routes/answers';
import { noticeRoutes } from './notices';
import { bibleRoutes } from './routes/bible';
import { studyRoutes } from './routes/studies';
import { studyPaperRoutes } from './routes/studyPapers';
import { syncRoutes, pruneTombstones } from './routes/sync';
import { groupRoutes } from './routes/group';
import { uploadRoutes, pruneUploads } from './routes/uploads';
import { startBackupSchedule } from './backup';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://fums.api.bible/f3",
  "frame-src 'self' https://www.biblegateway.com/passage/",
  "font-src 'self' data:",
  // Human-voice recordings stream from archive.org, where LibriVox keeps them.
  "connect-src 'self' https://archive.org https://*.archive.org",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "media-src 'self' blob: https://archive.org https://*.archive.org",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export async function buildApp(opts: { logger?: boolean } = {}) {
  openDb();
  serverSecret();
  loadLibrary();
  const app = Fastify({
    logger: opts.logger === false ? false : { level: config.logLevel },
    trustProxy: config.trustProxy,
    bodyLimit: 2 * 1024 * 1024,
    logController: new LogController({ disableRequestLogging: true }),
  });

  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  registerAuth(app);

  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('x-content-type-options', 'nosniff');
    if (!reply.hasHeader('referrer-policy')) reply.header('referrer-policy', 'same-origin');
    reply.header('permissions-policy', 'camera=(), microphone=(), geolocation=()');
    if (!reply.hasHeader('content-security-policy')) reply.header('content-security-policy', CSP);
    if (req.url.startsWith('/api/') && !reply.hasHeader('cache-control')) reply.header('cache-control', 'no-store');
    return payload;
  });

  app.setErrorHandler((err: FastifyError | HttpError, req, reply) => {
    if (err instanceof HttpError) {
      return reply.code(err.status).send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    const status = (err as FastifyError).statusCode ?? 500;
    if (status === 429) return reply.code(429).send({ error: { code: 'rate_limited', message: 'Too many tries. Please wait a minute and try again.' } });
    if (status >= 500) req.log.error(err);
    return reply.code(status).send({ error: { code: (err as FastifyError).code ?? 'error', message: status >= 500 ? 'Something went wrong on the server.' : err.message } });
  });

  app.get('/healthz', async () => ({ ok: true, version: config.version }));

  await app.register(accountRoutes);
  await app.register(adminRoutes);
  await app.register(aiRoutes);
  await app.register(answerRoutes);
  await app.register(noticeRoutes);
  await app.register(bibleRoutes);
  await app.register(studyRoutes);
  await app.register(studyPaperRoutes);
  await app.register(syncRoutes);
  await app.register(groupRoutes);
  await app.register(uploadRoutes);

  if (hasWeb()) {
    await app.register(fastifyStatic, {
      root: config.webDir,
      prefix: '/',
      wildcard: true,
      // The web build leaves a .br and .gz beside each script and style (apps/web/precompress.mjs).
      preCompressed: true,
      setHeaders(res, path) {
        if (/\/assets\//.test(path) || /\.(woff2?|png|svg|ico)(\.br|\.gz)?$/.test(path)) res.header('cache-control', 'public, max-age=31536000, immutable');
        else res.header('cache-control', 'no-cache');
      },
    });
  }

  app.setNotFoundHandler((req, reply) => {
    if (req.method === 'GET' && !req.url.startsWith('/api/') && hasWeb()) {
      reply.header('cache-control', 'no-cache');
      return reply.sendFile('index.html');
    }
    return reply.code(404).send({ error: { code: 'not_found', message: 'Not found.' } });
  });

  return app;
}

async function main() {
  const [cmd] = process.argv.slice(2);
  if (cmd === 'reset-admin') {
    // Locked-out admin: one command on the server prints a reset link.
    openDb();
    const admin = one<{ id: string; username: string }>("SELECT id, username FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1");
    if (!admin) {
      console.log('There is no admin yet. Open the app to run first-time setup.');
      process.exit(0);
    }
    const t = createResetToken(admin.id, 2);
    const base = config.publicUrl || `http://localhost:${config.port}`;
    console.log(`Reset link for ${admin.username} (valid for 2 hours):\n${base}/reset/${t}`);
    closeDb();
    return;
  }
  const app = await buildApp();
  startBackupSchedule((m) => app.log.info(m));
  const daily = () => {
    try {
      pruneTombstones();
      pruneUploads();
    } catch (e) {
      app.log.warn(e);
    }
  };
  setInterval(daily, 6 * 60 * 60 * 1000).unref();
  daily();
  // Reading reminders, for people who asked for them, checked every 10 minutes.
  if (mailNeedsPublicUrl()) app.log.warn('SMTP_URL is set but PUBLIC_URL is not, so email stays off. Set PUBLIC_URL to the address people use.');
  if (mailOn()) setInterval(() => void sendReminders(config.publicUrl).catch((e) => app.log.warn(e)), 10 * 60 * 1000).unref();
  await app.listen({ port: config.port, host: config.host });
  app.log.info(`Study Buddy ${config.version} is listening on port ${config.port}. Data folder: ${config.dataDir}`);
  if (!hasWeb()) app.log.warn(`The web app was not found in ${config.webDir}. Run "pnpm build" first.`);
  const stop = async () => {
    await app.close();
    closeDb();
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

if (!process.env.VITEST) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
