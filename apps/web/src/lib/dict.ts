// Bible dictionaries and topical indexes (Easton, Smith, Nave, Torrey), read from the server
// (see apps/server/src/dict.ts). They need a connection; what was read stays in memory for the visit.
import { useEffect, useState } from 'react';
import type { DictBody, DictCitation, DictSource } from '@sb/shared';
import { get } from './api';

export interface DictHit { source: string; k: string; h: string; preview: string }
export interface DictArticleDoc { source: DictSource; k: string; h: string; bodies: DictBody[]; others: { source: string; k: string }[] }
export interface DictVerse { cites: DictCitation[]; words: { h: string; places: { source: string; k: string }[] }[] }

const memo = new Map<string, Promise<unknown>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let p = memo.get(key) as Promise<T> | undefined;
  if (!p) {
    p = load();
    memo.set(key, p);
    p.catch(() => memo.delete(key));
  }
  return p;
}

export const dictSources = () => once('sources', async () => (await get<{ sources: DictSource[] }>('/dict')).sources);
export const dictSearch = (q: string) => once(`q:${q.toLowerCase()}`, async () => (await get<{ results: DictHit[] }>(`/dict/search?q=${encodeURIComponent(q)}`)).results);
export const dictArticle = (source: string, k: string) => once(`a:${source}:${k}`, () => get<DictArticleDoc>(`/dict/${source}/${encodeURIComponent(k)}`));
export const dictVerse = (v: number) => once(`v:${v}`, () => get<DictVerse>(`/dict/verse/${v}`));

/** A promise as state: { data, error } with data null while loading. */
export function useAsync<T>(load: (() => Promise<T>) | null, deps: unknown[]): { data: T | null; error?: string } {
  const [state, setState] = useState<{ data: T | null; error?: string }>({ data: null });
  useEffect(() => {
    if (!load) return setState({ data: null });
    let live = true;
    setState({ data: null });
    load().then((data) => live && setState({ data }), (e: Error) => live && setState({ data: null, error: navigator.onLine ? e.message : 'The Bible dictionaries need a connection.' }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function useDictSources(): DictSource[] | null {
  return useAsync(dictSources, []).data;
}
