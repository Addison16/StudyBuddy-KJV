import '../styles/covers.css';
import { useEffect, useState } from 'react';
import { COVER_FILE_ID, COVER_PRESETS, defaultCover, type CoverPreset, type StudyCoverSpec } from '@sb/shared';
import { useRecord } from '../lib/sync';

export const presetNames: Record<CoverPreset, string> = {
  calvary: 'Calvary', galilee: 'Sea of Galilee', lamp: 'Oil lamp', bible: 'Open Bible',
  jerusalem: 'Jerusalem', dove: 'Dove', olive: 'Olive tree', scroll: 'Scroll',
  creation: 'Creation', path: 'The narrow way', marriage: 'Marriage', tomb: 'Empty tomb',
};

export const coverKey = (id: string) => `study-cover:${id}`;
export function usePersonalCover(id?: string) {
  return useRecord<StudyCoverSpec>('prefs', id && coverKey(id));
}

function art(preset: CoverPreset) {
  return new URL(`../styles/covers/${preset}.webp`, import.meta.url).href;
}

// The shelf, overview and editor all use the same 3:4 frame. Keeping the
// object position and zoom origin together prevents gaps at the edges.
export function StudyCover({ id, cover, preview }: { id?: string; cover?: StudyCoverSpec; preview?: string }) {
  const [failed, setFailed] = useState('');
  const fallback = defaultCover(id);
  const spec: StudyCoverSpec = cover ?? fallback;
  const preset = 'preset' in spec && COVER_PRESETS.includes(spec.preset) ? spec.preset : fallback.preset;
  const photo = 'fileId' in spec && COVER_FILE_ID.test(spec.fileId)
    ? `/api/v1/files/${spec.fileId}?study=${encodeURIComponent(id ?? '')}` : undefined;
  const source = preview ?? photo ?? art(preset);
  useEffect(() => {
    if (!failed) return;
    const retry = () => setFailed('');
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [failed]);
  const frame = source === failed ? undefined : spec;
  const position = `${frame?.x ?? 50}% ${frame?.y ?? 50}%`;
  return (
    <span className="study-cover" data-tone={frame?.tone} aria-hidden="true">
      <img alt="" draggable={false} src={source === failed ? art(fallback.preset) : source}
        onError={() => setFailed(source)}
        style={{ objectPosition: position, transformOrigin: position, transform: `scale(${(frame?.zoom ?? 100) / 100})` }} />
    </span>
  );
}
