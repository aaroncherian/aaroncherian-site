// Reads the three spreadsheets in content/, checks them, and finds each piece's media.
// Node only (uses the file system). Used by the site build AND by the npm scripts,
// so `npm run check` checks exactly what the build will use.

import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { imageSize } from 'image-size';
import { z } from 'zod';
import { PAPERS } from './sky/scraps';
import { CACHE_DIR, circleLoopName, renderedPages, videoLoop, videoStill, type CircleJob } from '../../scripts/lib/stills';
import { circleFraming } from './framing';
import { CODE_OF, PRACTICES, type Code, type PracticeId, type ProjectType } from './sky/types';

export const ROOT = process.cwd();
export const CONTENT_DIR = path.join(ROOT, 'content');
export const MEDIA_DIR = path.join(ROOT, 'media');
export const PAGES_DIR = path.join(CONTENT_DIR, 'pages');
export const WRITING_DIR = path.join(CONTENT_DIR, 'writing');
export const FILES = {
  pieces: path.join(CONTENT_DIR, 'pieces.csv'),
  projects: path.join(CONTENT_DIR, 'projects.csv'),
  collections: path.join(CONTENT_DIR, 'threads.csv'), // the threads a piece can be on (called collections inside the code)
};

export const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'svg'];
export const VIDEO_EXT = ['mp4', 'webm', 'mov', 'm4v'];
export const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'ogg', 'wav'];
export const PROJECT_TYPES: ProjectType[] = ['story', 'gallery', 'plain'];

// ---------- types ----------

export interface Issue {
  level: 'error' | 'warning' | 'todo';
  file: string; // e.g. "pieces.csv"
  line?: number;
  message: string;
}

export interface MediaFile {
  abs: string;
  rel: string; // path from the project root, e.g. "media/freemocap/card-1.jpg"
  ext: string;
  width?: number;
  height?: number;
}

export interface MediaItem {
  name: string; // as written in the spreadsheet
  still?: MediaFile; // image (or GIF/SVG)
  video?: MediaFile;
  audio?: MediaFile; // a sound file (a song, a theme), played with a small player
  pdf?: MediaFile; // when the picture comes from a PDF (its pages are drawn into media-cache/)
  page?: number; // which page of that PDF
  pdfPending?: boolean; // the PDF is there but hasn't been turned into images yet
  stillPending?: boolean; // a video with no still yet (one is made automatically)
  loop?: MediaFile; // a small silent loop of the video, made automatically, that moves on the sky like a GIF
  expected: string; // where it is looked for, for messages
}

export interface Piece {
  id: string;
  title: string;
  project: string;
  practices: PracticeId[];
  codes: Code[];
  collections: string[];
  kind: string;
  media: MediaItem[];
  cover: number; // which of its media is shown on the homepage (marked with * in pieces.csv; else the first)
  ratio: number;
  strip?: number;
  section?: string;
  setNote?: string;
  setCols?: number;
  link?: string;
  year?: string;
  alt: string;
  description?: string;
  hidden: boolean;
  focus?: { x: number; y: number }; // which part of the picture the circle shows, % across and down (50 50 = middle)
  zoom?: number; // how close in the circle is (1 = the whole picture fits)
  size: number; // how much room it gets on the homepage, relative to the others (1 = normal)
  circleLoop?: MediaFile; // for a zoomed video: a sharp loop of just what the circle shows
  line: number;
}

export interface Project {
  id: string;
  name: string;
  label: string; // "|" in the sheet becomes a line break here
  type: ProjectType;
  years?: string;
  blurb?: string;
  sky?: [number, number]; // in % of the sky (x across, y down), if pinned
  paper: string; // the scrap it sits on in the overview (see PAPERS in src/lib/sky/scraps.ts)
  mount: 'tape' | 'corners'; // taped in, or held by photo corners
  row: number; // its row in the overview (0 = wherever it fits)
  note?: string; // a short line scrawled at the bottom of its scrap (falls back to blurb)
  pieces: string[]; // visible piece ids, in ring order
  pageFile?: string; // content/pages/<id>.mdx, if it exists
  href: string;
  line: number;
}

export interface Collection {
  id: string;
  name: string;
  description?: string;
  pieces: string[];
  line: number;
}

export interface Content {
  pieces: Piece[]; // visible pieces, in sheet order
  allPieces: Piece[]; // including hidden ones
  projects: Project[];
  collections: Collection[];
  piece: Record<string, Piece>;
  project: Record<string, Project>;
  collection: Record<string, Collection>;
  issues: Issue[];
  circleJobs: CircleJob[]; // zoomed video circles that need (or have) their own sharp loop
}

// ---------- small helpers ----------

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;

export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function splitList(s: string | undefined): string[] {
  return (s ?? '')
    .split(/[,;]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** "science, art" · "S+A" · "Science + Engineering" · "e" → practice ids */
export function parsePractices(s: string): { ids: PracticeId[]; bad: string[] } {
  const parts = s
    .split(/[,;+/&]|\band\b/i)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const ids: PracticeId[] = [];
  const bad: string[] = [];
  for (const p of parts) {
    const hit = PRACTICES.find((x) => x.id === p || x.id === p.replace(/s$/, '') || x.id.startsWith(p) || x.code.toLowerCase() === p);
    if (hit && p.length >= 1) {
      if (!ids.includes(hit.id)) ids.push(hit.id);
    } else bad.push(p);
  }
  ids.sort((a, b) => PRACTICES.findIndex((x) => x.id === a) - PRACTICES.findIndex((x) => x.id === b));
  return { ids, bad };
}

/** "3:4" · "3/4" · "0.75" · "16x9" → 0.75 / 1.777… */
export function parseRatio(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  const excel = t.match(/^(\d+):(\d\d):00$/); // Excel turns "3:4" into the time 3:04:00
  if (excel) return +excel[1] / +excel[2];
  const m = t.match(/^(\d+(?:\.\d+)?)\s*[:/x×]\s*(\d+(?:\.\d+)?)$/i);
  if (m) return +m[1] / +m[2];
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function ratioLabel(r: number): string {
  const known: [number, string][] = [
    [1, '1:1'], [3 / 4, '3:4'], [4 / 3, '4:3'], [4 / 5, '4:5'], [5 / 4, '5:4'], [2 / 3, '2:3'], [3 / 2, '3:2'],
    [16 / 9, '16:9'], [9 / 16, '9:16'], [7 / 4, '7:4'], [3.5 / 2, '7:4'], [16 / 10, '16:10'],
  ];
  const hit = known.find(([k]) => Math.abs(k - r) / k < 0.015);
  return hit ? hit[1] : r.toFixed(3);
}

function readCsv(file: string, issues: Issue[]): { row: Record<string, string>; line: number }[] {
  const name = path.basename(file);
  if (!fs.existsSync(file)) {
    issues.push({ level: 'error', file: name, message: `Missing file content/${name}.` });
    return [];
  }
  try {
    const out = parse(fs.readFileSync(file, 'utf8'), {
      columns: (h: string[]) => h.map((c) => c.trim().toLowerCase()),
      bom: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
      info: true,
    }) as { record: Record<string, string>; info: { lines: number } }[];
    return out
      .filter((r) => Object.values(r.record).some((v) => (v ?? '').trim() !== ''))
      .map((r) => ({ row: r.record, line: r.info.lines }));
  } catch (e) {
    issues.push({ level: 'error', file: name, message: `Could not read it as CSV: ${(e as Error).message}` });
    return [];
  }
}

function measure(abs: string): { width?: number; height?: number } {
  try {
    const d = imageSize(fs.readFileSync(abs));
    let { width, height } = d;
    if (d.orientation && d.orientation >= 5 && width && height) [width, height] = [height, width];
    return { width, height };
  } catch {
    return {};
  }
}

let mediaIndex: Map<string, string[]> | null = null;
/** folder (relative to media/, lowercased) → file names in it */
function indexMedia(): Map<string, string[]> {
  const idx = new Map<string, string[]>();
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name.startsWith('.')) continue;
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(abs);
      else {
        const folder = path.relative(MEDIA_DIR, dir).split(path.sep).join('/').toLowerCase();
        if (!idx.has(folder)) idx.set(folder, []);
        idx.get(folder)!.push(ent.name);
      }
    }
  };
  walk(MEDIA_DIR);
  return idx;
}

/** Find a media name like "card-1", "card-1.png" or "shared/logo" for a project. */
export function resolveMedia(projectId: string, name: string): MediaItem {
  if (!mediaIndex) mediaIndex = indexMedia();
  const clean = name.replace(/^\/+/, '');
  const hasFolder = clean.includes('/');
  const folder = (hasFolder ? path.dirname(clean) : projectId).toLowerCase();
  const base = path.basename(clean);
  const extGiven = path.extname(base).slice(1).toLowerCase();
  const stem = (extGiven ? base.slice(0, -(extGiven.length + 1)) : base).toLowerCase();
  const files = mediaIndex.get(folder) ?? [];
  const item: MediaItem = { name, expected: `media/${folder}/${extGiven ? base : base + '.jpg (or .png, .pdf, .gif, .mp4…)'}` };
  let pdfStem = '';
  for (const f of files) {
    const ext = path.extname(f).slice(1).toLowerCase();
    const fstem = f.slice(0, f.length - ext.length - 1).toLowerCase();
    if (fstem !== stem) continue;
    if (extGiven && ext !== extGiven && !(VIDEO_EXT.includes(extGiven) && IMAGE_EXT.includes(ext))) continue;
    const abs = path.join(MEDIA_DIR, folder, f);
    const rel = path.relative(ROOT, abs).split(path.sep).join('/');
    if (IMAGE_EXT.includes(ext) && !item.still) item.still = { abs, rel, ext, ...measure(abs) };
    if (VIDEO_EXT.includes(ext) && !item.video) item.video = { abs, rel, ext };
    if (AUDIO_EXT.includes(ext) && !item.audio) item.audio = { abs, rel, ext };
    if (ext === 'pdf' && !item.pdf) { item.pdf = { abs, rel, ext }; pdfStem = f.slice(0, -4); }
  }
  if (!item.still && item.pdf) {
    const pages = renderedPages(cacheFolder('pdf', item.pdf.abs), pdfStem);
    if (pages.length) item.still = fileFor(pages[0]);
    else item.pdfPending = true;
  }
  if (item.video) {
    // made from the video by scripts/lib/stills.ts: a still (unless you added your own) and a small loop
    const folder = cacheFolder('video', item.video.abs), stem = path.basename(item.video.abs).replace(/\.[^.]+$/, '');
    if (!item.still) {
      const still = videoStill(folder, stem);
      if (still) item.still = fileFor(still);
      else item.stillPending = true;
    }
    const loop = item.still?.ext === 'gif' ? null : videoLoop(folder, stem);
    if (loop) item.loop = { abs: loop, rel: path.relative(ROOT, loop).split(path.sep).join('/'), ext: 'mp4' };
  }
  return item;
}

/** Where images made from a file in media/ go: the same folder under media-cache/pdf/ or media-cache/video/. */
function cacheFolder(kind: 'pdf' | 'video', srcAbs: string): string {
  return path.join(ROOT, CACHE_DIR, kind, path.relative(MEDIA_DIR, path.dirname(srcAbs)));
}

function fileFor(abs: string): MediaFile {
  return { abs, rel: path.relative(ROOT, abs).split(path.sep).join('/'), ext: path.extname(abs).slice(1).toLowerCase(), ...measure(abs) };
}

/** Like resolveMedia, but a PDF with several pages becomes one item per page (a set). */
export function resolveMediaAll(projectId: string, name: string): MediaItem[] {
  const item = resolveMedia(projectId, name);
  if (!item.pdf || item.pdfPending || !item.still || item.still.abs.startsWith(MEDIA_DIR + path.sep)) return [item];
  const pages = renderedPages(cacheFolder('pdf', item.pdf.abs), path.basename(item.pdf.abs).slice(0, -4));
  if (pages.length < 2) return [{ ...item, page: 1 }];
  return pages.map((p, i) => ({ name: `${name} p${i + 1}`, still: fileFor(p), pdf: item.pdf, page: i + 1, expected: item.expected }));
}

// ---------- row shapes ----------

const PieceRow = z.object({
  id: z.string().regex(ID_RE, 'id must be lowercase letters, numbers and dashes, like "koi-pond"'),
  title: z.string().min(1, 'title is empty'),
  project: z.string().min(1, 'project is empty'),
  practices: z.string().min(1, 'practices is empty (use science, engineering and/or art)'),
  threads: z.string().default(''),
  kind: z.string().default(''),
  media: z.string().default(''),
  ratio: z.string().default(''),
  strip: z.string().default(''),
  section: z.string().default(''),
  set_note: z.string().default(''),
  set_cols: z.string().default(''),
  link: z.string().default(''),
  year: z.string().default(''),
  alt: z.string().default(''),
  description: z.string().default(''),
  hidden: z.string().default(''),
  focus: z.string().default(''),
  zoom: z.string().default(''),
  size: z.string().default(''),
});

const ProjectRow = z.object({
  id: z.string().regex(ID_RE, 'id must be lowercase letters, numbers and dashes, like "small-builds"'),
  name: z.string().min(1, 'name is empty'),
  label: z.string().default(''),
  type: z.string().default('plain'),
  years: z.string().default(''),
  blurb: z.string().default(''),
  sky_x: z.string().default(''),
  sky_y: z.string().default(''),
  paper: z.string().default(''),
  mount: z.string().default(''),
  row: z.string().default(''),
  note: z.string().default(''),
});

const CollectionRow = z.object({
  id: z.string().regex(ID_RE, 'id must be lowercase letters, numbers and dashes, like "design-graphics"'),
  name: z.string().min(1, 'name is empty'),
  description: z.string().default(''),
});

const yes = (s: string) => /^(y|yes|true|1|x|hide|hidden)$/i.test(s.trim());

function rowErrors(err: z.ZodError): string {
  return err.issues.map((i) => i.message).join('; ');
}

// ---------- the loader ----------

let cached: { sig: string; content: Content } | null = null;
function signature(): string {
  const parts: string[] = [];
  for (const f of Object.values(FILES)) parts.push(fs.existsSync(f) ? String(fs.statSync(f).mtimeMs) : '-');
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else parts.push(p + fs.statSync(p).mtimeMs); // a file replaced under the same name counts too
    }
  };
  walk(MEDIA_DIR);
  walk(path.join(ROOT, CACHE_DIR));
  return parts.join('|');
}

/** loadContent(), but reused while nothing in content/, media/ or media-cache/ has changed. */
export function getContent(): Content {
  const sig = signature();
  if (!cached || cached.sig !== sig) cached = { sig, content: loadContent() };
  return cached.content;
}

export function loadContent(): Content {
  mediaIndex = null; // re-scan media/ every time (cheap, and picks up new files in dev)
  const issues: Issue[] = [];

  // projects
  const projects: Project[] = [];
  const project: Record<string, Project> = {};
  for (const { row, line } of readCsv(FILES.projects, issues)) {
    const r = ProjectRow.safeParse(row);
    if (!r.success) {
      issues.push({ level: 'error', file: 'projects.csv', line, message: rowErrors(r.error) });
      continue;
    }
    const v = r.data;
    if (project[v.id]) {
      issues.push({ level: 'error', file: 'projects.csv', line, message: `Two projects use the id "${v.id}".` });
      continue;
    }
    const type = (v.type || 'plain').toLowerCase() as ProjectType;
    if (!PROJECT_TYPES.includes(type)) {
      issues.push({ level: 'error', file: 'projects.csv', line, message: `type "${v.type}" should be story, gallery or plain.` });
    }
    let sky: [number, number] | undefined;
    if (v.sky_x || v.sky_y) {
      const x = Number(v.sky_x), y = Number(v.sky_y);
      if (Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 100 && y >= 0 && y <= 100) sky = [x, y];
      else issues.push({ level: 'error', file: 'projects.csv', line, message: `sky_x / sky_y should be numbers from 0 to 100 (got "${v.sky_x}", "${v.sky_y}").` });
    }
    const paper = (v.paper || 'plain').toLowerCase();
    if (!(PAPERS as string[]).includes(paper)) issues.push({ level: 'warning', file: 'projects.csv', line, message: `paper "${v.paper}" should be one of ${PAPERS.join(', ')}; using plain.` });
    const mount = (v.mount || 'tape').toLowerCase();
    if (mount !== 'tape' && mount !== 'corners') issues.push({ level: 'warning', file: 'projects.csv', line, message: `mount "${v.mount}" should be tape or corners; using tape.` });
    const rowNum = v.row ? Number(v.row) : 0;
    if (v.row && !(Number.isInteger(rowNum) && rowNum > 0)) issues.push({ level: 'warning', file: 'projects.csv', line, message: `row "${v.row}" should be a whole number from 1 up; it'll be placed wherever it fits.` });
    const mdx = ['mdx', 'md'].map((e) => path.join(PAGES_DIR, `${v.id}.${e}`)).find((f) => fs.existsSync(f));
    if (type === 'story' && !mdx) {
      issues.push({ level: 'warning', file: 'projects.csv', line, message: `"${v.id}" is a story project but content/pages/${v.id}.mdx doesn't exist yet, so it has no page.` });
    }
    const p: Project = {
      id: v.id,
      name: v.name,
      label: (v.label || v.name).split('|').map((s) => s.trim()).join('\n'),
      type: PROJECT_TYPES.includes(type) ? type : 'plain',
      years: v.years || undefined,
      blurb: v.blurb || undefined,
      sky,
      paper: (PAPERS as string[]).includes(paper) ? paper : 'plain',
      mount: mount === 'corners' ? 'corners' : 'tape',
      row: Number.isInteger(rowNum) && rowNum > 0 ? rowNum : 0,
      note: v.note || undefined,
      pieces: [],
      pageFile: mdx,
      href: type === 'story' && mdx ? `/projects/${v.id}/` : '',
      line,
    };
    projects.push(p);
    project[p.id] = p;
  }

  // collections
  const collections: Collection[] = [];
  const collection: Record<string, Collection> = {};
  for (const { row, line } of readCsv(FILES.collections, issues)) {
    const r = CollectionRow.safeParse(row);
    if (!r.success) {
      issues.push({ level: 'error', file: 'threads.csv', line, message: rowErrors(r.error) });
      continue;
    }
    const v = r.data;
    if (collection[v.id]) {
      issues.push({ level: 'error', file: 'threads.csv', line, message: `Two threads use the id "${v.id}".` });
      continue;
    }
    const c: Collection = { id: v.id, name: v.name, description: v.description || undefined, pieces: [], line };
    collections.push(c);
    collection[c.id] = c;
  }

  // pieces
  const allPieces: Piece[] = [];
  const piece: Record<string, Piece> = {};
  const stripSeen = new Map<number, string>();
  for (const { row, line } of readCsv(FILES.pieces, issues)) {
    const r = PieceRow.safeParse(row);
    if (!r.success) {
      issues.push({ level: 'error', file: 'pieces.csv', line, message: `${row.id || '(no id)'}: ${rowErrors(r.error)}` });
      continue;
    }
    const v = r.data;
    const at = (level: Issue['level'], message: string) => issues.push({ level, file: 'pieces.csv', line, message: `${v.id}: ${message}` });
    if (piece[v.id]) {
      at('error', `two pieces use this id.`);
      continue;
    }
    if (!project[v.project]) at('error', `project "${v.project}" isn't in projects.csv (known: ${projects.map((p) => p.id).join(', ')}).`);
    const pr = parsePractices(v.practices);
    if (pr.bad.length) at('error', `practices "${pr.bad.join(', ')}" not recognised (use science, engineering, art).`);
    if (!pr.ids.length) at('error', `needs at least one practice.`);
    const cols = splitList(v.threads);
    for (const c of cols) if (!collection[c]) at('error', `thread "${c}" isn't in threads.csv (known: ${collections.map((x) => x.id).join(', ')}).`);

    // a name ending in * is the picture shown for the piece on the homepage (its cover); otherwise the first one is
    const names = v.media.split('|').map((s) => s.trim()).filter(Boolean);
    let cover = 0;
    const media: MediaItem[] = [];
    for (const n of names) {
      const items = resolveMediaAll(v.project, n.replace(/\*$/, ''));
      if (n.endsWith('*')) cover = media.length;
      media.push(...items);
    }
    const first = media[cover];
    const measured = first?.still?.width && first.still.height ? first.still.width / first.still.height : null;
    const written = parseRatio(v.ratio);
    if (v.ratio && written === null) at('error', `ratio "${v.ratio}" should look like 3x4 (width x height) or 1.5.`);
    if (measured && written && Math.abs(measured - written) / written > 0.04) {
      at('warning', `ratio column says ${v.ratio} but ${first.still!.rel} is ${ratioLabel(measured)}; using the image's own shape.`);
    }
    if (!media.length) at('todo', `no media listed yet (it shows as a placeholder).`);
    for (const m of media) {
      if (m.pdfPending) at('warning', `${m.pdf!.rel} hasn't been turned into images yet; it happens on npm run dev, check or build.`);
      else if (m.stillPending) at('warning', `${m.video!.rel} has no still image yet; one is made on npm run dev, check or build (or add your own with the same name, e.g. .jpg).`);
      else if (!m.still && !m.video) at('todo', `media "${m.name}" not found yet: add ${m.expected}`);
      else if (m.video && !m.still) at('warning', `${m.video.rel} has no still image; add one with the same name (e.g. .jpg) for the sky and as the video poster.`);
    }

    let strip: number | undefined;
    if (v.strip) {
      const n = Number(v.strip);
      if (!Number.isInteger(n) || n < 1) at('error', `strip should be a whole number from 1 up (got "${v.strip}").`);
      else if (stripSeen.has(n)) at('error', `strip ${n} is also used by "${stripSeen.get(n)}".`);
      else {
        strip = n;
        stripSeen.set(n, v.id);
      }
    }
    let setCols: number | undefined;
    if (v.set_cols) {
      const n = Number(v.set_cols);
      if (!Number.isInteger(n) || n < 1 || n > 6) at('error', `set_cols should be 1–6 (got "${v.set_cols}").`);
      else setCols = n;
    }
    if (!v.description) at('todo', `no description yet.`);
    // framing of the circle: focus = "across down" in % (words left/right/top/bottom/centre work too), zoom = 1–5
    let focus: Piece['focus'];
    if (v.focus) {
      const words: Record<string, [number?, number?]> = { left: [0], right: [100], top: [, 0], bottom: [, 100], center: [50, 50], centre: [50, 50], middle: [50, 50] };
      let x: number | undefined, y: number | undefined;
      const nums = v.focus.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
      if (nums.length) [x, y] = nums;
      for (const w of v.focus.toLowerCase().match(/[a-z]+/g) ?? []) {
        const hit = words[w];
        if (hit) { x = hit[0] ?? x; y = hit[1] ?? y; }
      }
      if (x === undefined && y === undefined) at('warning', `focus should be two numbers, % across and % down, like "40 50" (got "${v.focus}"); ignoring it.`);
      else {
        const clamp = (n: number) => Math.min(100, Math.max(0, n));
        if ([x, y].some((n) => n !== undefined && (n < 0 || n > 100))) at('warning', `focus numbers are percentages, 0–100 (got "${v.focus}").`);
        focus = { x: clamp(x ?? 50), y: clamp(y ?? 50) };
      }
    }
    let zoom: number | undefined;
    if (v.zoom) {
      const z = Number(v.zoom.replace(/x$/i, ''));
      if (!Number.isFinite(z) || z < 1 || z > 5) at('warning', `zoom should be a number from 1 to 5, like 1.5 (got "${v.zoom}"); ignoring it.`);
      else if (z !== 1) zoom = z;
    }
    // size on the homepage: small, big, huge, or a number (1 = normal; it scales the piece's area)
    let size = 1;
    if (v.size) {
      const named: Record<string, number> = { small: 0.7, normal: 1, big: 2.1, large: 2.1, huge: 3 };
      const n = named[v.size.toLowerCase()] ?? Number(v.size.replace(/x$/i, ''));
      if (!Number.isFinite(n) || n < 0.3 || n > 4) at('warning', `size should be small, big, huge or a number from 0.3 to 4 (got "${v.size}"); using normal.`);
      else size = n;
    }

    const p: Piece = {
      id: v.id,
      title: v.title,
      project: v.project,
      practices: pr.ids,
      codes: pr.ids.map((id) => CODE_OF[id]),
      collections: cols.filter((c) => collection[c]),
      kind: (v.kind || 'image').toLowerCase(),
      media,
      ratio: measured ?? written ?? 1,
      cover,
      size,
      strip,
      section: v.section ? v.section.replace(/^#/, '') : undefined,
      setNote: v.set_note || undefined,
      setCols,
      link: v.link || undefined,
      year: v.year || undefined,
      alt: v.alt || v.title,
      description: v.description || undefined,
      hidden: yes(v.hidden),
      focus,
      zoom,
      line,
    };
    allPieces.push(p);
    piece[p.id] = p;
  }

  const pieces = allPieces.filter((p) => !p.hidden && project[p.project]);

  // a zoomed video circle gets its own loop cut from the full-size video, so it stays sharp
  const circleJobs: CircleJob[] = [];
  for (const p of pieces) {
    const m = p.media[0];
    if (!p.zoom || p.zoom < 1.15 || !m?.video || !m.still?.width || !m.still?.height) continue;
    const framing = circleFraming(m.still.width / m.still.height, p.focus, p.zoom);
    const stem = path.basename(m.video.abs).replace(/\.[^.]+$/, '');
    const out = path.join(cacheFolder('video', m.video.abs), circleLoopName(stem, framing));
    circleJobs.push({ video: m.video.abs, out, width: m.still.width, height: m.still.height, framing });
    if (fs.existsSync(out)) p.circleLoop = { abs: out, rel: path.relative(ROOT, out).split(path.sep).join('/'), ext: 'mp4' };
  }

  for (const p of pieces) {
    project[p.project].pieces.push(p.id);
    for (const c of p.collections) collection[c].pieces.push(p.id);
  }
  for (const p of projects) {
    if (!p.pieces.length) issues.push({ level: 'warning', file: 'projects.csv', line: p.line, message: `"${p.id}" has no pieces, so it won't appear in the sky.` });
    if (!p.row && p.pieces.length) issues.push({ level: 'todo', file: 'projects.csv', line: p.line, message: `"${p.id}" has no row, so it's added wherever it fits at the end of the page.` });
  }
  for (const c of collections) {
    if (!c.pieces.length) issues.push({ level: 'warning', file: 'threads.csv', line: c.line, message: `"${c.id}" has no pieces yet.` });
  }
  if (stripSeen.size && stripSeen.size < 6) {
    issues.push({ level: 'warning', file: 'pieces.csv', message: `${stripSeen.size} pieces are in the first-look strip; it shows 6, so give at least 6 a strip number.` });
  }

  return { pieces, allPieces, projects: projects.filter((p) => p.pieces.length), collections, piece, project, collection, issues, circleJobs };
}
