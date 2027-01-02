// Preset keys travel in study files. Their artwork is bundled with the app.
export const COVER_PRESETS = [
  'calvary', 'galilee', 'lamp', 'bible', 'jerusalem', 'dove',
  'olive', 'scroll', 'creation', 'path', 'marriage', 'tomb',
] as const;
export type CoverPreset = typeof COVER_PRESETS[number];
export const COVER_TONES = ['natural', 'warm', 'mono'] as const;
export const COVER_FILE_ID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

export type StudyCoverSpec = ({ preset: CoverPreset } | { fileId: string }) & {
  /** Scale and focal position in percentages. Defaults to centered at 100%. */
  zoom?: number;
  x?: number;
  y?: number;
  tone?: typeof COVER_TONES[number];
};

const builtins: Record<string, CoverPreset> = {
  'meet-jesus': 'galilee',
  'sure-of-salvation': 'calvary',
  'learning-to-pray': 'lamp',
  'how-to-read-your-bible': 'bible',
  'life-in-the-church': 'olive',
  romans: 'calvary',
  'sermon-on-the-mount': 'path',
  'holy-spirit': 'dove',
  genesis: 'creation',
  'sharing-your-faith': 'galilee',
  hebrews: 'jerusalem',
  'christ-in-the-ot': 'scroll',
  covenants: 'olive',
  'knowing-god': 'lamp',
  'daniel-revelation': 'creation',
  'jehovah-and-yhwh': 'scroll',
  'is-jesus-god': 'tomb',
  'seeking-god-first-in-marriage': 'marriage',
  'jehovahs-witnesses': 'bible',
  'yahweh-and-baal': 'jerusalem',
  'ruckman-genesis': 'creation',
  'ruckman-kings': 'jerusalem',
  'ruckman-gospels': 'galilee',
  'does-jesus-have-to-be-god': 'calvary',
  'questions-christians-hear': 'lamp',
};

export function defaultCover(id?: string): { preset: CoverPreset } {
  return { preset: id && Object.hasOwn(builtins, id) ? builtins[id] : 'bible' };
}
