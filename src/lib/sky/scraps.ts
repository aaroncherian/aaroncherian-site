// The overview as a notebook page: each project's pieces sit together on their own scrap of paper (or, for the art,
// on a card held by photo corners), shown at their true shapes. Shared by the build and the browser.
//
// Positions are in "sky units": 100 wide. The desktop page is DESK_H tall; the phone page is as tall as it needs.

import type { SkyData, SkyProject } from './types';

export type Paper = 'plain' | 'stock' | 'kraft' | 'ruled' | 'legal' | 'graph' | 'card' | 'card-warm' | 'card-grey';
export const PAPERS: Paper[] = ['plain', 'stock', 'kraft', 'ruled', 'legal', 'graph', 'card', 'card-warm', 'card-grey'];
export type Mount = 'tape' | 'corners';

export interface ScrapBox {
  x: number; // centre, sky units
  y: number;
  w: number;
  h: number;
  r: number; // tilt, degrees
}
export interface ScrapLayout {
  scraps: Record<string, ScrapBox>;
  pieces: Record<string, { x: number; y: number; w: number }>; // centre and width (frame included)
  labels: Record<string, { x: number; y: number; r: number; mw: number }>; // centre of the name, its tilt and widest line
  notes: Record<string, { x: number; y: number; r: number; mw: number }>; // centre of the scrawled note
  height: number;
}

// a repeatable "random" number in 0–1 from a string and a salt, so the page looks the same on every visit
export function hash01(s: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The proportions a piece is drawn at: its real ones, with the extremes reined in. */
export const drawRatio = (r: number) => Math.max(0.62, Math.min(2.3, r || 1));

interface Opts {
  width: number; // usable width, sky units
  left: number; // left margin
  area: number; // every piece gets this much area (sky units²), so tall ones don't shrink
  gap: number; // between pieces on a scrap
  pad: number; // scrap padding at the sides
  band: number; // room at the top for the name
  bandLine: number; // extra room when the name wraps onto a second line
  char: number; // rough width of one character of a name
  page: number; // room for "page →"
  rowMax: number; // widest a row of pieces may get on one scrap
  tilt: number; // largest tilt for taped scraps, degrees (cards hang straighter)
  noteChar: number; // rough width of one character of the scrawled note
  noteLine: number; // its line height
  noteMin: number; // narrowest a scrap with a note may be
}

const FRAME = 0.04; // a print's white border, as a share of its width (matches .fr padding)
const pieceH = (w: number, r: number) => w * ((1 - 2 * FRAME) / r + 2 * FRAME);

/** Size one project's scrap and lay its pieces out on it (positions relative to the scrap's top-left). */
type PieceInfo = Record<string, { ratio: number; size: number }>;

function sizeScrap(p: SkyProject, info: PieceInfo, o: Opts) {
  const ws = p.members.map((k) => Math.sqrt(o.area * (info[k].size || 1) * drawRatio(info[k].ratio)));
  const hs = p.members.map((k, i) => pieceH(ws[i], drawRatio(info[k].ratio)));
  const tot = ws.reduce((a, b) => a + b, 0) + o.gap * (p.members.length - 1);
  // rows: as few as fit, but big groups go to at least two so a scrap doesn't become a long strip
  const n = p.members.length;
  let nr = Math.max(1, Math.ceil(tot / o.rowMax), n >= 5 && tot > o.rowMax * 0.75 ? 2 : 1);
  let rows: number[][] = [];
  // split into nr rows of about equal width; add a row if one still comes out too wide
  for (;;) {
    const target = tot / nr;
    rows = [[]];
    let cur = 0;
    p.members.forEach((_, i) => {
      if (cur > 0 && cur + ws[i] > target + 2 && rows.length < nr) { rows.push([]); cur = 0; }
      rows[rows.length - 1].push(i);
      cur += ws[i] + o.gap;
    });
    const widest = Math.max(...rows.map((r) => r.reduce((a, i) => a + ws[i], 0) + o.gap * (r.length - 1)));
    if (widest <= o.rowMax || nr >= n) break;
    nr++;
  }
  const rowW = rows.map((r) => r.reduce((a, i) => a + ws[i], 0) + o.gap * (r.length - 1));
  const rowH = rows.map((r) => Math.max(...r.map((i) => hs[i])));
  // the name: one line if it fits, else two (balanced)
  const name = p.label.replace(/\n/g, ' ');
  // capitals are wider than lower case: count them as about one and a third
  const ems = (t: string) => [...t].reduce((a, ch) => a + (ch >= 'A' && ch <= 'Z' ? 1.35 : ch === ' ' ? 0.55 : 1), 0);
  const one = ems(name) * o.char, wrap = one > 13 * o.char;
  const nameW = wrap ? (ems(name) / 2 + 2) * o.char : one;
  const pageW = p.href ? o.page : 0;
  const w = Math.max(Math.max(...rowW) + 2 * o.pad, nameW + pageW + 2 * o.pad + 0.6, p.scrawl ? o.noteMin : 0);
  const band = o.band + (wrap ? o.bandLine : 0);
  // the scrawl: as many lines as it takes at this width
  const perLine = Math.max(8, Math.floor((w - 2 * o.pad) / o.noteChar));
  const noteLines = p.scrawl ? Math.ceil(p.scrawl.length / perLine) : 0;
  const foot = noteLines ? noteLines * o.noteLine + 1.0 : 0;
  const h = band + rowH.reduce((a, b) => a + b + o.gap, 0) + 0.6 + foot;
  const at: Record<string, [number, number, number]> = {};
  let y = band;
  rows.forEach((r, ri) => {
    let x = (w - rowW[ri]) / 2;
    const yc = y + rowH[ri] / 2;
    r.forEach((i) => { at[p.members[i]] = [x + ws[i] / 2, yc, ws[i]]; x += ws[i] + o.gap; });
    y += rowH[ri] + o.gap;
  });
  return { w, h, band, foot, at, nameW: nameW + 0.6 };
}

/** Rotate (x, y) about (cx, cy) by r degrees. */
function turn(x: number, y: number, cx: number, cy: number, r: number): [number, number] {
  const a = (r * Math.PI) / 180, dx = x - cx, dy = y - cy;
  return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
}

function finish(data: SkyData, sizes: Record<string, ReturnType<typeof sizeScrap>>, centres: Record<string, [number, number]>, o: Opts): Omit<ScrapLayout, 'height'> {
  const scraps: ScrapLayout['scraps'] = {}, pieces: ScrapLayout['pieces'] = {}, labels: ScrapLayout['labels'] = {}, notes: ScrapLayout['notes'] = {};
  for (const p of data.projects) {
    const s = sizes[p.id], [cx, cy] = centres[p.id];
    const r = (hash01(p.id, 1) - 0.5) * 2 * o.tilt * (p.mount === 'corners' ? 0.45 : 1);
    scraps[p.id] = { x: cx, y: cy, w: s.w, h: s.h, r };
    const x0 = cx - s.w / 2, y0 = cy - s.h / 2;
    for (const k of p.members) {
      const [px, py, pw] = s.at[k];
      const [tx, ty] = turn(x0 + px, y0 + py, cx, cy, r);
      pieces[k] = { x: tx, y: ty, w: pw };
    }
    // the name is centred across the top of its scrap
    const [lx, ly] = turn(cx, y0 + s.band / 2 + 0.2, cx, cy, r);
    labels[p.id] = { x: lx, y: ly, r, mw: s.w - 2 * o.pad };
    if (s.foot) { const [nx, ny] = turn(cx, y0 + s.h - s.foot / 2 - 0.15, cx, cy, r); notes[p.id] = { x: nx, y: ny, r, mw: s.w - 2 * o.pad }; }
  }
  return { scraps, pieces, labels, notes };
}

/** Desktop: projects in the rows given by projects.csv (row column; sheet order within a row), fitted to the page. */
export function scrapsDesktop(data: SkyData, H: number): ScrapLayout {
  const info: PieceInfo = Object.fromEntries(data.pieces.map((q) => [q.id, { ratio: q.ratio, size: q.size }]));
  const o: Opts = { width: 94.5, left: 2.75, area: 32.5, gap: 1.0, pad: 1.2, band: 4.1, bandLine: 2.2, char: 0.86, page: 1.8, rowMax: 36, tilt: 1.5, noteChar: 0.6, noteLine: 1.55, noteMin: 11.5 };
  const sizes = Object.fromEntries(data.projects.map((p) => [p.id, sizeScrap(p, info, o)]));
  // rows: as set in the sheet; projects without a row are packed into rows after them
  const byRow = new Map<number, SkyProject[]>();
  const loose: SkyProject[] = [];
  for (const p of data.projects) (p.row > 0 ? (byRow.get(p.row) ?? byRow.set(p.row, []).get(p.row)!) : loose).push(p);
  const rows = [...byRow.keys()].sort((a, b) => a - b).map((k) => byRow.get(k)!);
  for (const p of loose) {
    const last = rows[rows.length - 1];
    const used = last ? last.reduce((a, q) => a + sizes[q.id].w + 2, 0) : Infinity;
    if (last && used + sizes[p.id].w <= o.width) last.push(p); else rows.push([p]);
  }
  const rowH = rows.map((r) => Math.max(...r.map((p) => sizes[p.id].h)));
  // the page is as tall as the usual 16:10 unless the rows need more
  H = Math.max(H, rowH.reduce((a, b) => a + b, 0) + 1.4 * (rows.length - 1) + 3);
  const spare = H - rowH.reduce((a, b) => a + b, 0);
  const vgap = Math.max(1.2, Math.min(3.2, spare / (rows.length + 1)));
  let y = Math.max(1.2, (H - rowH.reduce((a, b) => a + b, 0) - vgap * (rows.length - 1)) / 2);
  const centres: Record<string, [number, number]> = {};
  rows.forEach((row, ri) => {
    const ws = row.map((p) => sizes[p.id].w), tot = ws.reduce((a, b) => a + b, 0);
    // even gaps, and the row centred on the page, so spacing is the same everywhere
    const gap = row.length > 1 ? Math.max(-0.6, Math.min(3.2, (o.width - tot) / (row.length - 1))) : 0;
    const span = tot + gap * (row.length - 1), squeeze = span > o.width ? o.width / span : 1;
    let x = o.left + Math.max(0, (o.width - span) / 2);
    row.forEach((p) => {
      const s = sizes[p.id];
      // a little looser than a grid: each scrap set slightly differently in its row
      const jy = (hash01(p.id, 3) - 0.5) * 0.8;
      const dy = (rowH[ri] - s.h) * hash01(p.id, 4) * 0.35;
      centres[p.id] = [x + (s.w / 2) * squeeze, y + s.h / 2 + dy + jy];
      x += (s.w + gap) * squeeze;
    });
    y += rowH[ri] + vgap;
  });
  // keep scraps from covering each other (they may overlap at the very edges, like a real page)
  const ids = data.projects.map((p) => p.id);
  for (let it = 0; it < 200; it++) for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
    const A = centres[ids[a]], B = centres[ids[b]], sa = sizes[ids[a]], sb = sizes[ids[b]];
    const ox = (sa.w + sb.w) / 2 - 0.8 - Math.abs(B[0] - A[0]), oy = (sa.h + sb.h) / 2 - 0.8 - Math.abs(B[1] - A[1]);
    if (ox > 0 && oy > 0) {
      if (ox < oy) { const m = ((B[0] > A[0] ? 1 : -1) * ox) / 2; A[0] -= m; B[0] += m; }
      else { const m = ((B[1] > A[1] ? 1 : -1) * oy) / 2; A[1] -= m; B[1] += m; }
    }
  }
  for (const id of ids) {
    const c = centres[id], s = sizes[id];
    c[0] = Math.min(o.left + o.width + 1.6 - s.w / 2, Math.max(o.left - 1.6 + s.w / 2, c[0]));
    c[1] = Math.min(H - 0.8 - s.h / 2, Math.max(0.8 + s.h / 2, c[1]));
  }
  return { ...finish(data, sizes, centres, o), height: H };
}

/** Phone: one scrap under another, in sheet order (row, then position), each the width of the page. */
export function scrapsPhone(data: SkyData): ScrapLayout {
  const info: PieceInfo = Object.fromEntries(data.pieces.map((q) => [q.id, { ratio: q.ratio, size: q.size }]));
  const o: Opts = { width: 92, left: 4, area: 360, gap: 2.6, pad: 4, band: 13.5, bandLine: 7, char: 2.7, page: 5.5, rowMax: 84, tilt: 1.2, noteChar: 1.9, noteLine: 4.9, noteMin: 40 };
  const order = [...data.projects].sort((a, b) => (a.row || 99) - (b.row || 99));
  const sizes = Object.fromEntries(order.map((p) => [p.id, sizeScrap(p, info, o)]));
  const centres: Record<string, [number, number]> = {};
  let y = 4;
  for (const p of order) {
    const s = sizes[p.id];
    const x = o.left + s.w / 2 + Math.max(0, o.width - s.w) * hash01(p.id, 5);
    centres[p.id] = [x, y + s.h / 2];
    y += s.h + 7;
  }
  return { ...finish(data, sizes, centres, o), height: +(y + 1).toFixed(1) };
}
