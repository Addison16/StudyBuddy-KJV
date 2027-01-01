import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Check, ImagePlus, RotateCcw } from 'lucide-react';
import { COVER_PRESETS, defaultCover, type StudyCoverSpec } from '@sb/shared';
import { startUpload } from '../lib/uploads';
import { presetNames, StudyCover } from './StudyCover';
import { ErrorBox, Seg, Sheet } from './ui';

interface Props {
  id?: string;
  value?: StudyCoverSpec;
  original?: StudyCoverSpec;
  personal?: boolean;
  onSave: (cover?: StudyCoverSpec) => void | Promise<void>;
  onClose: () => void;
}

const percent = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

export function StudyCoverEditor({ id, value, original, personal, onSave, onClose }: Props) {
  const [draft, setDraft] = useState(value);
  const [photo, setPhoto] = useState<{ file: File; url: string }>();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const drag = useRef<{ left: number; top: number; dx: number; dy: number; x: number; y: number }>(null);
  const mounted = useRef(false);
  const cover: StudyCoverSpec = draft ?? original ?? defaultCover(id);
  const { zoom = 100, x = 50, y = 50, tone = 'natural' } = cover;
  const label = photo || 'fileId' in cover ? 'Custom photo' : presetNames[cover.preset];

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  function choose(preset?: StudyCoverSpec) {
    setPhoto(undefined);
    setDraft(preset);
    setError(undefined);
  }

  async function pickPhoto(file: File) {
    setBusy(true);
    setError(undefined);
    const url = URL.createObjectURL(file);
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error();
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!mounted.current) return URL.revokeObjectURL(url);
      setDraft(defaultCover());
      setPhoto({ file, url });
    } catch {
      URL.revokeObjectURL(url);
      setError(new Error('Choose a readable JPEG, PNG or WebP image.'));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setError(undefined);
    setBusy(true);
    try {
      let result = draft;
      if (photo) {
        if (!navigator.onLine) throw new Error('Reconnect to upload a photo, or choose an offline preset.');
        const file = await startUpload(photo.file, 'cover', 'Study cover');
        result = { fileId: file.id, x, y, zoom, tone };
      }
      if (!mounted.current) return;
      await onSave(result);
      onClose();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  function beginDrag(e: PointerEvent<HTMLDivElement>) {
    const img = e.currentTarget.querySelector('img');
    if (busy || !img?.naturalWidth || !e.isPrimary) return;
    const { clientWidth: w, clientHeight: h, naturalWidth: iw, naturalHeight: ih } = img;
    const scale = Math.max(w / iw, h / ih) * zoom / 100;
    drag.current = { left: e.clientX, top: e.clientY, dx: iw * scale - w, dy: ih * scale - h, x, y };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !e.isPrimary || busy) return;
    setDraft({ ...cover,
      x: d.dx > 0.5 ? percent(d.x - 100 * (e.clientX - d.left) / d.dx) : d.x,
      y: d.dy > 0.5 ? percent(d.y - 100 * (e.clientY - d.top) / d.dy) : d.y,
    });
  }

  return (
    <Sheet open center title="Edit cover" onClose={onClose} actions={
      <button type="button" className="btn small primary" disabled={busy} onClick={() => void save()}>
        {busy ? 'Working…' : 'Save cover'}
      </button>
    }>
      <fieldset className="cover-editor stack" disabled={busy}>
        <p className="small quiet">{personal ? 'Only you see this cover. It syncs across your devices.'
          : 'Your cover goes with the study when you publish or export it.'}</p>
        <ErrorBox error={error} />
        <div className="cover-tools">
          <div className="cover-preview" role="group" tabIndex={0} aria-label="Cover preview. Drag or use arrow keys to reposition."
            onPointerDown={beginDrag} onPointerMove={move} onLostPointerCapture={() => { drag.current = null; }}
            onKeyDown={e => {
              if (busy || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
              e.preventDefault();
              setDraft({ ...cover,
                x: percent(x + (e.key === 'ArrowLeft' ? 5 : e.key === 'ArrowRight' ? -5 : 0)),
                y: percent(y + (e.key === 'ArrowUp' ? 5 : e.key === 'ArrowDown' ? -5 : 0)),
              });
            }}>
            <StudyCover id={id} cover={cover} preview={photo?.url} />
          </div>
          <div className="stack tight">
            <strong aria-live="polite">{label}</strong>
            <span className="tiny quiet">Zoom in and drag to frame the image.</span>
            <label className="cover-zoom small">Zoom <span>{zoom}%</span>
              <input type="range" min="100" max="250" step="1" value={zoom} aria-label="Cover zoom"
                aria-valuetext={`${zoom}%`} onChange={e => setDraft({ ...cover, zoom: Number(e.target.value) })} />
            </label>
            <button className="btn small" type="button" onClick={() => picker.current?.click()}><ImagePlus />Choose photo</button>
            <input type="file" hidden ref={picker} accept="image/jpeg,image/png,image/webp" aria-label="Cover photo" onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void pickPhoto(file);
            }} />
          </div>
        </div>
        {(photo || 'fileId' in cover) && !personal && <small className="quiet">Publishing or exporting includes the full photo, even outside the frame.</small>}
        <Seg label="Cover colors" value={tone} onChange={tone => setDraft({ ...cover, tone })}
          items={[{ id: 'natural', label: 'Original' }, { id: 'warm', label: 'Warm' }, { id: 'mono', label: 'B&W' }]} />
        <div className="row between">
          <strong>Presets</strong>
          <button className="btn small ghost" type="button" onClick={() => choose()}><RotateCcw />Restore default</button>
        </div>
        <div className="cover-presets" role="group" aria-label="Cover presets">
          {COVER_PRESETS.map(preset => {
            const selected = !photo && 'preset' in cover && cover.preset === preset;
            return <button key={preset} type="button" aria-label={presetNames[preset]} title={presetNames[preset]}
              aria-pressed={selected} onClick={() => choose({ preset })}>
              <StudyCover cover={{ preset }} />
              {selected && <Check aria-hidden />}
            </button>;
          })}
        </div>
      </fieldset>
    </Sheet>
  );
}
