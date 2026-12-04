// Makes the outline the Bible places map is drawn on, and writes it to
// packages/bible-data/snapshots/map-outline.json.
//
// The outline is cut from Natural Earth's 1:10m land, lakes and rivers (public domain,
// https://www.naturalearthdata.com/about/terms-of-use/), pinned to one commit of the
// nvkelso/natural-earth-vector repository. Only the Bible lands are kept (Spain to Persia, the Black Sea
// to Ethiopia), simplified twice: once for the whole region, and once in finer detail for the land of
// Israel, where most places are. The app draws it offline with no map tiles.
//
// To refresh it: pnpm tsx packages/bible-data/snapshot-map.ts, look at the map, then write the new
// checksum into sources.json.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const COMMIT = 'ca96624a56bd078437bca8184e78163e5039ad19';
const BASE = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${COMMIT}/geojson/`;

/** The whole map: [west, south, east, north] in degrees. */
export const WORLD: Box = [-10, 10, 62, 47];
/** The land of Israel and its neighbours, drawn in finer detail. */
export const NEAR: Box = [33.4, 28.6, 37.6, 34.4];
type Box = [number, number, number, number];
type Pt = [number, number];

const RIVERS = new Set(['Jordan', 'Nile', 'Rosetta Branch', 'Damietta Branch', 'Euphrates', 'Tigris', 'Dicle', 'Tevere', 'Kizilirmak', 'Kiz?lirmak', 'Karun', 'Orontes', 'Asi', 'Atbara', 'El Bahr el Abyad', 'Blue Nile', 'Abay', 'Danube', 'Evros', 'Strymnas', 'Ceyhan', 'Seyhan']);

function source(name: string): { features: { properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } | null }[] } {
  const cache = join(here, '.cache', `${name}.geojson`);
  if (!existsSync(cache)) {
    mkdirSync(dirname(cache), { recursive: true });
    console.log(`Downloading ${name}...`);
    writeFileSync(cache, execFileSync('curl', ['-sSfL', BASE + name + '.geojson'], { maxBuffer: 64 * 1024 * 1024 }));
  }
  return JSON.parse(readFileSync(cache, 'utf8'));
}

/** Cuts a closed ring to a box (Sutherland–Hodgman). */
export function clipRing(ring: Pt[], [w, s, e, n]: Box): Pt[] {
  const edges: [(p: Pt) => boolean, (a: Pt, b: Pt) => Pt][] = [
    [(p) => p[0] >= w, (a, b) => [w, a[1] + ((b[1] - a[1]) * (w - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= e, (a, b) => [e, a[1] + ((b[1] - a[1]) * (e - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= s, (a, b) => [a[0] + ((b[0] - a[0]) * (s - a[1])) / (b[1] - a[1]), s]],
    [(p) => p[1] <= n, (a, b) => [a[0] + ((b[0] - a[0]) * (n - a[1])) / (b[1] - a[1]), n]],
  ];
  let out = ring;
  for (const [inside, cross] of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(cross(prev, cur));
        out.push(cur);
      } else if (inside(prev)) out.push(cross(prev, cur));
    }
    if (!out.length) break;
  }
  return out;
}

/** Cuts a line to a box, keeping each piece that lies inside. */
export function clipLine(line: Pt[], [w, s, e, n]: Box): Pt[][] {
  const inside = (p: Pt) => p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n;
  const pieces: Pt[][] = [];
  let cur: Pt[] = [];
  for (const p of line) {
    if (inside(p)) cur.push(p);
    else if (cur.length) {
      pieces.push(cur);
      cur = [];
    }
  }
  if (cur.length) pieces.push(cur);
  return pieces.filter((p) => p.length > 1);
}

/** Douglas–Peucker. */
export function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1e-12;
    let far = -1;
    let at = 0;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > far) {
        far = d;
        at = i;
      }
    }
    if (far > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Douglas–Peucker for a closed ring: split at the point farthest from the first, so neither half is closed. */
export function simplifyRing(r: Pt[], tol: number): Pt[] {
  let far = 0;
  for (let i = 1; i < r.length; i++) if (Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]) > Math.hypot(r[far][0] - r[0][0], r[far][1] - r[0][1])) far = i;
  if (far === 0) return r;
  return [...simplify(r.slice(0, far + 1), tol).slice(0, -1), ...simplify([...r.slice(far), r[0]], tol).slice(0, -1)];
}

function area(r: Pt[]) {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [x1, y1] = r[i];
    const [x2, y2] = r[(i + 1) % r.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a / 2);
}

function rings(geom: { type: string; coordinates: unknown } | null): Pt[][] {
  if (!geom) return [];
  if (geom.type === 'Polygon') return geom.coordinates as Pt[][];
  if (geom.type === 'MultiPolygon') return (geom.coordinates as Pt[][][]).flat();
  return [];
}
function lines(geom: { type: string; coordinates: unknown } | null): Pt[][] {
  if (!geom) return [];
  if (geom.type === 'LineString') return [geom.coordinates as Pt[]];
  if (geom.type === 'MultiLineString') return geom.coordinates as Pt[][];
  return [];
}

/** Rounds and flattens a ring to [lon, lat, lon, lat, ...]. */
const flat = (r: Pt[], dp: number) => r.flatMap(([x, y]) => [Number(x.toFixed(dp)), Number(y.toFixed(dp))]);

function areas(features: ReturnType<typeof source>['features'], box: Box, tol: number, minArea: number, dp: number) {
  const out: number[][] = [];
  for (const f of features)
    for (const r of rings(f.geometry)) {
      const c = clipRing(r.slice(0, -1), box);
      if (c.length < 3 || area(c) < minArea) continue;
      const s = simplifyRing(c, tol);
      if (s.length >= 3) out.push(flat(s, dp));
    }
  return out;
}
function paths(features: ReturnType<typeof source>['features'], box: Box, tol: number, dp: number) {
  const out: number[][] = [];
  for (const f of features)
    for (const l of lines(f.geometry))
      for (const piece of clipLine(l, box)) {
        const s = simplify(piece, tol);
        if (s.length >= 2) out.push(flat(s, dp));
      }
  return out;
}

function main() {
  const land = source('ne_10m_land').features;
  const lakes = source('ne_10m_lakes').features.filter((f) => f.properties.featurecla !== 'Reservoir' && Number(f.properties.scalerank) <= 8);
  const rivers = source('ne_10m_rivers_lake_centerlines').features.filter((f) => RIVERS.has(String(f.properties.name)));
  const outline = {
    source: `Natural Earth 1:10m land, lakes and rivers (public domain), github.com/nvkelso/natural-earth-vector at ${COMMIT}`,
    world: WORLD,
    near: NEAR,
    // [lon, lat, lon, lat, ...] rings and lines.
    land: areas(land, WORLD, 0.04, 0.02, 2),
    lakes: areas(lakes, WORLD, 0.02, 0.003, 2),
    rivers: paths(rivers, WORLD, 0.03, 2),
    nearLand: areas(land, NEAR, 0.004, 0.0005, 3),
    nearLakes: areas(lakes, NEAR, 0.003, 0.0001, 3),
    nearRivers: paths(rivers, NEAR, 0.003, 3),
  };
  const file = join(here, 'snapshots', 'map-outline.json');
  const text = JSON.stringify(outline);
  writeFileSync(file, text);
  const n = (a: number[][]) => a.reduce((t, r) => t + r.length / 2, 0);
  console.log(`Wrote ${file}: ${(text.length / 1024).toFixed(0)} KB, land ${n(outline.land)} points, near ${n(outline.nearLand)} points, ${outline.rivers.length} river lines.`);
  console.log(`sha256 ${createHash('sha256').update(text).digest('hex')}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
