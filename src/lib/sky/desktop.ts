// The desktop sky (16:10): overview, project grids, constellations and plates.
// A straight port of the L4 design's layout logic, driven by the content data.

import { regionName, NAME_OF_CODE, type Box, type Code, type PieceView, type PlateView, type SkyData, type SkyState, type View } from './types';
import { DESK_D0, DESK_H, deskRadius } from './place';

const D0 = DESK_D0, CAP = 5.4, CAPD = 4, GAP = 1.6, LH = 3.6;

export interface Ring { ks: string[]; cx: number; cy: number; R: number; n: number; ly: number }

/** Each project's ring: where its pieces sit in the overview. Shared with the phone layout. */
export function rings(data: SkyData, device: 'desktop' | 'phone', radius: (n: number, label: string) => number, d0: number, lonelyLabelGap: number) {
  const T: Record<string, [number, number]> = {};
  const G: Record<string, Ring> = {};
  for (const p of data.projects) {
    const c = device === 'desktop' ? p.sky : p.phone;
    const ks = p.members, n = ks.length;
    const R = radius(n, p.label);
    const start = n === 2 ? 180 : -90;
    ks.forEach((k, i) => {
      const t = ((start + (360 * i) / n) * Math.PI) / 180;
      T[k] = n > 1 ? [c[0] + R * Math.cos(t), c[1] + R * Math.sin(t)] : [c[0], c[1]];
    });
    G[p.id] = { ks, cx: c[0], cy: c[1], R, n, ly: n > 1 ? c[1] : c[1] + d0 / 2 + lonelyLabelGap };
  }
  return { T, G };
}

/** The pieces a selection shows, in sky order. */
export function selection(data: SkyData, state: SkyState): { M: string[] | null; mode: View['mode'] } {
  const sel = state.sel;
  const flat = data.projects.flatMap((p) => p.members);
  if (!sel) return { M: null, mode: 'sky' };
  if (sel.k === 'project') return { M: data.projects.find((p) => p.id === sel.id)?.members.slice() ?? [], mode: 'grid' };
  if (sel.k === 'collection') {
    const c = data.collections.find((x) => x.id === sel.id);
    const set = new Set(c?.members ?? []);
    return { M: flat.filter((k) => set.has(k)), mode: 'const' };
  }
  const code = sel.id as Code;
  const byId = Object.fromEntries(data.pieces.map((p) => [p.id, p]));
  return { M: flat.filter((k) => byId[k].codes.includes(code)), mode: 'const' };
}

/** Deterministic scatter + relaxation for a constellation; then a nearest-neighbour tree for the lines. */
export function constellation(
  ids: string[],
  salt: number,
  frame: { lo: [number, number]; hi: [number, number]; sp: number; bw: number; d: number; lh: number; pad: number; push: number; iters: number; stack?: boolean },
) {
  const n = ids.length;
  const rnd = (i: number, j: number) => {
    const v = Math.sin(i * 12.9898 + j * 78.233 + salt * 3.17) * 43758.5453;
    return v - Math.floor(v);
  };
  const { lo, hi, sp, bw, d, lh, pad, push, iters } = frame;
  const pts = ids.map((_, i) =>
    frame.stack
      ? [lo[0] + rnd(i, 1) * (hi[0] - lo[0]), lo[1] + ((i + rnd(i, 2)) / n) * (hi[1] - lo[1])]
      : [lo[0] + rnd(i, 1) * (hi[0] - lo[0]), lo[1] + rnd(i, 2) * (hi[1] - lo[1])],
  );
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = pts[i], b = pts[j];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      if (Math.abs(dx) + Math.abs(dy) < 0.01) { dx = 0.1; dy = 0.07; }
      const dist = Math.hypot(dx, dy);
      if (dist < sp) {
        const p = ((sp - dist) / 2) * push;
        a[0] -= (dx / dist) * p; a[1] -= (dy / dist) * p; b[0] += (dx / dist) * p; b[1] += (dy / dist) * p;
      }
      const ox = bw + pad - Math.abs(dx), oy = d + lh + pad - Math.abs(dy);
      if (ox > 0 && oy > 0) {
        if (ox / (bw + pad) < oy / (d + lh + pad)) { const p = (ox / 2) * (dx < 0 ? -1 : 1); a[0] -= p; b[0] += p; }
        else { const p = (oy / 2) * (dy < 0 ? -1 : 1); a[1] -= p; b[1] += p; }
      }
    }
    for (const p of pts) {
      p[0] = Math.min(hi[0], Math.max(lo[0], p[0]));
      p[1] = Math.min(hi[1], Math.max(lo[1], p[1]));
    }
  }
  return pts as [number, number][];
}

export function tree(pts: [number, number][]) {
  const out: { a: [number, number]; b: [number, number] }[] = [];
  if (!pts.length) return out;
  const done = [0];
  while (done.length < pts.length) {
    let best: [number, number, number] | null = null;
    for (const i of done) pts.forEach((p, j) => {
      if (done.includes(j)) return;
      const dd = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]);
      if (!best || dd < best[2]) best = [i, j, dd];
    });
    done.push(best![1]);
    out.push({ a: pts[best![0]], b: pts[best![1]] });
  }
  return out;
}

/** Image height ÷ width inside a plate frame with 1.6% padding. */
const fk = (r: number) => 0.968 / r + 0.032;

export function plateInfo(data: SkyData, state: SkyState, id: string, top: number, ctop: number): PlateView {
  const pc = data.pieces.find((p) => p.id === id)!;
  const pj = data.projects.find((p) => p.id === pc.project)!;
  const ks = pj.members, i = ks.indexOf(id), n = ks.length;
  const sel = state.sel;
  const gallery = pj.type === 'gallery';
  return {
    id,
    title: pc.title,
    kicker: pj.name,
    codes: pc.codes,
    practice: regionName(pc.codes),
    setNote: pc.setCount > 1 ? pc.setNote || `A set of ${pc.setCount}` : '',
    description: pc.description,
    href: pc.href,
    go: `See it in the ${pj.name} project →`,
    link: pc.link,
    openSet: !pj.href && n > 1 && !(sel && sel.k === 'project' && sel.id === pj.id) ? pj.id : '',
    setLabel: `See all ${n} in ${pj.name} →`,
    soon: !pj.href && !gallery,
    multi: n > 1,
    pos: `${i + 1} of ${n}`,
    prev: ks[(i - 1 + n) % n],
    next: ks[(i + 1) % n],
    top,
    ctop,
  };
}

export function titleFor(data: SkyData, state: SkyState, M: string[] | null): { title: string; sub: string } {
  const sel = state.sel;
  if (!sel || !M) return { title: '', sub: '' };
  const byId = Object.fromEntries(data.pieces.map((p) => [p.id, p]));
  const n = M.length, pieces = n + (n === 1 ? ' piece' : ' pieces');
  if (sel.k === 'project') {
    const pj = data.projects.find((p) => p.id === sel.id)!;
    const regs: string[] = [];
    for (const k of M) { const r = regionName(byId[k].codes); if (!regs.includes(r)) regs.push(r); }
    return { title: pj.name, sub: `${pieces} · ${regs.join(', ')}${!pj.href && pj.type !== 'gallery' ? ' · page to come' : ''}` };
  }
  if (sel.k === 'collection') {
    const c = data.collections.find((x) => x.id === sel.id)!;
    const from: string[] = [];
    for (const k of M) { const nm = data.projects.find((p) => p.id === byId[k].project)!.name; if (!from.includes(nm)) from.push(nm); }
    return { title: c.name, sub: `${pieces} from ${from.length > 1 ? from.slice(0, -1).join(', ') + ' and ' + from[from.length - 1] : from[0] ?? ''}` };
  }
  const sys = data.projects.filter((p) => p.members.some((k) => M.includes(k))).length;
  return { title: NAME_OF_CODE[sel.id as Code], sub: `${pieces} across ${sys} projects` };
}

export function computeDesktop(data: SkyData, state: SkyState): View {
  const H = DESK_H, A = 100 / H;
  const { sel, plate } = state;
  const byId = Object.fromEntries(data.pieces.map((p) => [p.id, p]));
  const ids = data.pieces.map((p) => p.id);
  const { T, G } = rings(data, 'desktop', deskRadius, D0, 2.4);
  const { M, mode } = selection(data, state);
  const shape = mode === 'grid' && !plate ? 'sq' : 'c';

  // project grid
  const GR: Record<string, [number, number, number]> = {};
  let dense = false;
  if (mode === 'grid' && M && M.length) {
    const n = M.length;
    const fit = (cap: number) => {
      let best: { cols: number; rows: number; cw: number; empty: number } | null = null;
      for (let cols = 1; cols <= n; cols++) {
        const rows = Math.ceil(n / cols);
        const cw = Math.min(19, (96 - (cols - 1) * GAP) / cols, (H - 3 - (rows - 1) * GAP) / rows - cap);
        const empty = cols * rows - n;
        if (!best || cw > best.cw + 0.01 || (cw > best.cw - 0.01 && empty <= best.empty)) best = { cols, rows, cw, empty };
      }
      return best!;
    };
    let best = fit(CAP), cap = CAP;
    if (best.cw < 14) { dense = true; cap = CAPD; best = fit(CAPD); }
    const { cols, rows, cw } = best;
    const tw = cols * cw + (cols - 1) * GAP, th = rows * (cw + cap) + (rows - 1) * GAP;
    const x0 = 50 - tw / 2, y0 = Math.max(1.5, (H - 2 - th) * 0.32);
    M.forEach((k, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      GR[k] = [x0 + c * (cw + GAP) + cw / 2, y0 + r * (cw + cap + GAP) + cw / 2, cw];
    });
  }

  // constellation
  const CS: Record<string, [number, number, number]> = {};
  const lines: View['lines'] = [];
  let lab = false;
  if (mode === 'const' && M && M.length && sel) {
    const n = M.length;
    const d = n <= 4 ? 14 : n <= 6 ? 12 : n <= 10 ? 10 : Math.max(6.5, Math.min(9.5, Math.sqrt((92 * (H - 5)) / n) * 0.52));
    lab = n <= 10;
    const bw = lab ? Math.max(d, 14) : d, lh = lab ? LH : 0;
    const salt = sel.id.length + (sel.k === 'practice' ? 7 : 0);
    const fw = Math.min(92, 44 + 8 * n), fh = Math.min(H - 5, 30 + 4.5 * n);
    const fx = 50 - fw / 2, fy = H / 2 - fh / 2;
    const lo: [number, number] = [Math.max(2 + bw / 2, fx + d / 2), Math.max(2 + d / 2, fy + d / 2)];
    const hi: [number, number] = [Math.min(98 - bw / 2, fx + fw - d / 2), Math.min(H - 2 - d / 2 - lh, fy + fh - d / 2 - lh)];
    const sp = Math.sqrt((fw * fh) / n) * 0.82;
    const pts = constellation(M, salt, { lo, hi, sp, bw, d, lh, pad: 2, push: 0.35, iters: 220 });
    const bx0 = Math.min(...pts.map((p) => p[0])) - bw / 2, bx1 = Math.max(...pts.map((p) => p[0])) + bw / 2;
    const by0 = Math.min(...pts.map((p) => p[1])) - d / 2, by1 = Math.max(...pts.map((p) => p[1])) + d / 2 + lh;
    const sx = 50 - (bx0 + bx1) / 2, sy = H / 2 - (by0 + by1) / 2;
    for (const p of pts) { p[0] += sx; p[1] += sy; }
    M.forEach((k, i) => { CS[k] = [pts[i][0], pts[i][1], d]; });
    for (const { a, b } of tree(pts)) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      lines.push({ x: a[0], y: a[1] * A, w: Math.hypot(dx, dy), a: Math.atan2(dy, dx), o: plate ? 0 : 1 });
    }
  }

  const pos = (x: number, y: number, w: number, o: number): Box => ({ x, y: y * A, w, o });
  const pieces: Record<string, PieceView> = {};
  for (const k of ids) {
    let b: Box;
    if (GR[k]) b = pos(GR[k][0], GR[k][1], GR[k][2], 1);
    else if (CS[k]) b = pos(CS[k][0], CS[k][1], CS[k][2], 1);
    else b = pos(T[k][0], T[k][1], D0, M ? 0 : 1);
    pieces[k] = { ...b, cap: GR[k] || (CS[k] && lab) ? 1 : 0, on: false };
  }

  const extras: Record<string, Box> = {};
  for (const p of data.pieces) for (let j = 1; j < p.setCount; j++) extras[`${p.id}:${j}`] = { x: 33, y: (H / 2) * A, w: 20, o: 0 };
  let here: Box = { x: 33, y: 57.4 * A, w: 4.4, o: 0 };
  let ptTop = 2;
  let plateView: View['plate'] = null;

  if (plate && byId[plate]) {
    const pc = byId[plate];
    const pj = data.projects.find((p) => p.id === pc.project)!;
    const ks = pj.members, n = ks.length, r = pc.ratio;
    for (const k of ids) { pieces[k].o = 0; pieces[k].cap = 0; }
    if (pc.setCount > 1) {
      const cnt = pc.setCount, cols = Math.min(pc.setCols, cnt), rows = Math.ceil(cnt / cols);
      const w = Math.min((62 - (cols - 1) * 2.2) / cols, (49 - (rows - 1) * 2.2) / rows / fk(r)), h = w * fk(r);
      const tw = cols * w + (cols - 1) * 2.2, th = rows * h + (rows - 1) * 2.2;
      const x0 = 33 - tw / 2;
      ptTop = 2 + Math.max(0, (49 - Math.max(th, 30)) / 2);
      const cell = (i: number) => [x0 + (i % cols) * (w + 2.2) + w / 2, ptTop + Math.floor(i / cols) * (h + 2.2) + h / 2];
      const c0 = cell(0);
      // each image keeps its own shape: one taller than the first is narrowed to fit its cell
      const wj = (j: number) => Math.min(w, (w * fk(r)) / fk(pc.setRatios[j] ?? r));
      pieces[plate] = { ...pos(c0[0], c0[1], w, 1), cap: 0, on: true };
      for (let j = 1; j < cnt; j++) { const c = cell(j); extras[`${plate}:${j}`] = pos(c[0], c[1], wj(j), 1); }
    } else {
      const pw = Math.min(58, 49 / fk(r)), h = pw * fk(r);
      ptTop = 2 + Math.max(0, (49 - Math.max(h, 30)) / 2);
      pieces[plate] = { ...pos(33, ptTop + h / 2, pw, 1), cap: 0, on: true };
    }
    if (n > 1) {
      const x0 = 33 - ((n - 1) * 5.6) / 2;
      ks.forEach((k, i) => {
        if (k !== plate) pieces[k] = { ...pos(x0 + i * 5.6, 57.4, 4.4, 1), cap: 0, on: false };
        else here = pos(x0 + i * 5.6, 57.4, 4.4, 1);
      });
    }
    plateView = plateInfo(data, state, plate, ptTop * A, 0);
  }

  const orbs: View['orbs'] = {};
  const labels: View['labels'] = {};
  for (const p of data.projects) {
    const g = G[p.id];
    if (g.n > 1) orbs[p.id] = { x: g.cx, y: g.cy * A, w: 2 * g.R, d: 2 * g.R, o: sel || plate ? 0 : 1 };
    labels[p.id] = { x: g.cx, y: g.ly * A, o: sel || plate ? 0 : 1 };
  }

  const { title, sub } = titleFor(data, state, M);
  return {
    device: 'desktop',
    mode: plate ? 'plate' : mode,
    shape,
    dense,
    aspect: H / 100,
    pieces,
    extras,
    orbs,
    labels,
    lines,
    here,
    sheet: { top: 0, h: 0, o: 0 },
    plate: plateView,
    title,
    sub,
  };
}
