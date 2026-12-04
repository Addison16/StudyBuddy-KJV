// Optional email. Off unless the server is given an SMTP server and its own address in its environment:
//   SMTP_URL=smtps://user:password@smtp.example.com:465   (or smtp://...:587, which upgrades with STARTTLS)
//   SMTP_FROM="Study Buddy <bible@example.com>"
//   PUBLIC_URL=https://study.example.org
// PUBLIC_URL is required because links in emails (reset links above all) must never be built from a
// request's Host header, which anyone can set.
// With it on, people can ask for a password reset link by email, admins can email invites and reset links,
// and anyone who chooses can get a short reading reminder on days they have not read. Nothing else is sent.
// SMTP_URL=memory keeps messages in memory instead of sending them (for tests).
import { createHmac, timingSafeEqual } from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import { all, one, run } from './db';
import { now, serverSecret, getSettings } from './util';
import { config } from './config';

export interface Mail { to: string; subject: string; text: string }
export const sentMail: Mail[] = [];

let transport: Transporter | null | undefined;
const url = () => process.env.SMTP_URL?.trim() ?? '';
/** Email is on when an SMTP server and PUBLIC_URL are both set. */
export const mailOn = () => !!url() && !!config.publicUrl;
/** SMTP is set but PUBLIC_URL is not, so email stays off. */
export const mailNeedsPublicUrl = () => !!url() && !config.publicUrl;
export const mailFrom = () => process.env.SMTP_FROM?.trim() || `Study Buddy <no-reply@${new URL(config.publicUrl || 'http://localhost').hostname}>`;

function transporter(): Transporter | null {
  if (transport !== undefined) return transport;
  transport = url() && url() !== 'memory' ? nodemailer.createTransport(url()) : null;
  return transport;
}

/** Sends one plain-text email. Throws when sending fails, so the caller can say so. */
export async function sendMail(m: Mail): Promise<void> {
  if (!mailOn()) throw new Error('Email is not set up on this server.');
  const text = `${m.text.trim()}\n\n-- \n${getSettings().serverName}, a Study Buddy server\n`;
  if (url() === 'memory') {
    sentMail.push({ ...m, text });
    return;
  }
  await transporter()!.sendMail({ from: mailFrom(), to: m.to, subject: m.subject, text });
}

// ---------------------------------------------------------------- reading reminders

export interface ReminderPrefs { on: boolean; hour: number; tz: string }

export function reminderPrefs(userId: string): ReminderPrefs {
  const r = one<{ reminders: number; hour: number; tz: string }>('SELECT reminders, hour, tz FROM email_prefs WHERE user_id = ?', userId);
  return { on: !!r?.reminders, hour: r?.hour ?? 19, tz: r?.tz ?? 'UTC' };
}

export function setReminderPrefs(userId: string, p: ReminderPrefs) {
  run(
    `INSERT INTO email_prefs(user_id, reminders, hour, tz) VALUES(?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET reminders = excluded.reminders, hour = excluded.hour, tz = excluded.tz`,
    userId, p.on ? 1 : 0, p.hour, p.tz,
  );
}

/** A link token that turns one person's reminders off, without signing in. */
export function stopToken(userId: string): string {
  return createHmac('sha256', serverSecret()).update(`stop-reminders:${userId}`).digest('base64url').slice(0, 32);
}
export function checkStopToken(userId: string, t: string): boolean {
  const want = Buffer.from(stopToken(userId));
  const got = Buffer.from(t);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** The local date and hour in a time zone, and when that local day began (ms since 1970). */
export function localNow(tz: string, at = now()): { day: string; hour: number; dayStart: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  } catch {
    return localNow('UTC', at);
  }
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const [y, mo, d, h, mi, se] = [n('year'), n('month'), n('day'), n('hour'), n('minute'), n('second')];
  // The zone's offset now, from the local clock read as if it were UTC.
  const offset = Date.UTC(y, mo - 1, d, h, mi, se) - Math.floor(at / 1000) * 1000;
  const pad = (x: number) => String(x).padStart(2, '0');
  return { day: `${y}-${pad(mo)}-${pad(d)}`, hour: h, dayStart: Date.UTC(y, mo - 1, d) - offset };
}

/**
 * Sends today's reminders: to each person who turned them on, has an email address, has reached their
 * chosen hour, has not been reminded today, and has read nothing yet today, by their own clock.
 */
export async function sendReminders(origin: string, at = now()): Promise<number> {
  if (!mailOn()) return 0;
  const rows = all<{ user_id: string; hour: number; tz: string; last_day: string | null; email: string; display_name: string }>(
    `SELECT p.user_id, p.hour, p.tz, p.last_day, u.email, u.display_name FROM email_prefs p JOIN users u ON u.id = p.user_id
     WHERE p.reminders = 1 AND u.email IS NOT NULL AND u.email != '' AND u.status = 'active'`,
  );
  let sent = 0;
  for (const r of rows) {
    const t = localNow(r.tz, at);
    if (t.hour < r.hour || r.last_day === t.day) continue;
    const read = one<{ n: number }>("SELECT COUNT(*) AS n FROM records WHERE user_id = ? AND collection = 'activity' AND updated_at >= ?", r.user_id, t.dayStart)?.n ?? 0;
    run('UPDATE email_prefs SET last_day = ? WHERE user_id = ?', t.day, r.user_id);
    if (read > 0) continue;
    try {
      await sendMail({
        to: r.email,
        subject: 'A few minutes in the Word today?',
        text: `Hello ${r.display_name},\n\nYou have not opened your Bible in Study Buddy today. A chapter takes about four minutes:\n${origin}/read\n\n"Thy word is a lamp unto my feet, and a light unto my path." Psalm 119:105\n\nYou asked for this reminder. To stop it: ${origin}/api/v1/email/stop?u=${encodeURIComponent(r.user_id)}&t=${stopToken(r.user_id)}`,
      });
      sent++;
    } catch {
      // Tried again tomorrow.
    }
  }
  return sent;
}
