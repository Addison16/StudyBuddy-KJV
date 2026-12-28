import { useEffect, useMemo, useState } from 'react';
import { EDITIONS, ONLINE_EDITIONS, onlineEdition, type BiblePack, type Book, type Edition, type OnlineChapter } from '@sb/shared';
import { useEditionText } from './library';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMe, type Me } from './session';
import { catalogue, usePersonalChapter, type PersonalInfo } from './modernBibles';
import { userDb } from './db';
import { get } from './api';

export function useEditionOptions() {
  const me = useMe();
  const db = userDb();
  const copies = useLiveQuery(async () => {
    const rows = await db.meta.where('key').startsWith(catalogue).toArray();
    return { db, list: rows.map(r => r.value as PersonalInfo) };
  }, [db]);
  const personal = copies?.db === db ? copies.list : [];
  const streams = ['net', ...(me.server.onlineEditions ?? [])];
  const available = ONLINE_EDITIONS.filter(e => streams.includes(e.id) || personal.some(p => p.id === e.id));
  return { editions: [...EDITIONS, ...available], personal, streams };
}

// A synced preference must not send a new device's reading activity to a third party.
// Consent lasts only for this signed-in session and this provider.
const allowed = new WeakMap<Me, Set<string>>();

export function useReaderText(edition: Edition, book: Book | undefined, ch: number) {
  const builtIn = useEditionText(edition);
  const remote = onlineEdition(edition.id);
  const copy = usePersonalChapter(remote?.id, book, ch);
  const db = userDb();
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{
    key: string; db: typeof db; value?: OnlineChapter; error?: string;
  }>();
  const me = useMe();
  const provider = edition.id === 'net' ? 'net' : 'api';
  const supported = provider === 'net' || me.server.onlineEditions?.includes(edition.id);
  const unavailable = !!(remote && copy && !copy.personal && !supported);
  const canStream = supported && allowed.get(me)?.has(provider);
  const request = remote && book && copy && !copy.personal && canStream
    ? '/bible/online/' + remote.id + '/' + book.id + '/' + ch : '';
  const key = request + ':' + attempt;
  useEffect(() => {
    if (!request) { setAnswer(undefined); return; }
    const controller = new AbortController();
    get<OnlineChapter>(request, controller.signal).then(value => {
      if (!controller.signal.aborted) setAnswer({ key, db, value });
    }, err => {
      if (!controller.signal.aborted) setAnswer({ key, db, error: err.message });
    });
    return () => controller.abort();
  }, [db, key, request]);
  const result = request && answer?.key === key && answer.db === db ? answer : undefined;
  const chapter = copy?.personal ? copy.chapter : result?.value?.chapter;
  // Keep verse tools on the same source as the screen, without caching a chapter as a download.
  const pack = useMemo((): BiblePack | null => {
    if (!book || !chapter) return null;
    const chapters = [];
    chapters[ch - 1] = chapter;
    return { format: 1, edition: edition.id, source: edition.name, text: { [book.id]: chapters } };
  }, [book, ch, chapter, edition]);
  const open = () => {
    if (!allowed.has(me)) allowed.set(me, new Set());
    allowed.get(me)!.add(provider);
    setAttempt(n => n + 1);
  };
  const consent = !!(remote && copy && !copy.personal && supported && !canStream);
  const error = unavailable ? 'To read this edition here, add your personal copy under Online on this device.'
    : copy?.personal && !chapter ? 'Your personal copy does not include this chapter.' : result?.error;
  return {
    ...(remote ? { pack, error } : builtIn), remote, open, consent, unavailable,
    personal: !!copy?.personal, online: result?.value,
  };
}
