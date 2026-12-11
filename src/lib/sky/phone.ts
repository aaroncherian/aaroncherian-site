// The phone sky: one tall column, swipeable strip and filters, and a sheet that opens where you tapped.
// A port of the L4 phone design's layout logic.

import type { Box, PieceView, SkyData, SkyState, View } from './types';
import { PHONE_D0, phoneRadius } from './place';
import { constellation, plateInfo, rings, selection, titleFor, tree } from './desktop';

const D0 = PHONE_D0;
const fk = (r: number) => 0.968 / r + 0.032;

export function computePhone(data: SkyData, state: SkyState): View {
  const H = data.phoneHeight;
  const { sel, plate } = state;
  const byId = Object.fromEntries(data.pieces.map((p) => [p.id, p]));
  const ids = data.pieces.map((p) => p.id);
  const { T, G } = rings(data, 'phone', phoneRadius, D0, 6);
  const { M, mode } = selection(data, state);
  const shape = mode === 'grid' && !plate ? 'sq' : 'c';

  // project grid: 2 columns, 3 when it gets long
  const GR: Record<string, [number, number, number]> = {};
  if (mode === 'grid' && M && M.length) {
    const n = M.length, cap = 12.3, gap = 3;
    let cols = 2, cw = (100 - gap) / 2;
    if (Math.ceil(n / 2) * (cw + cap + gap) > H - 6) { cols = 3; cw = (100 - 2 * gap) / 3; }
    M.forEach((k, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      GR[k] = [c * (cw + gap) + cw / 2, 2 + r * (cw + cap + gap) + cw / 2, cw];
    });
  }

  // constellation, stacked down the page
  const CS: Record<string, [number, number, number]> = {};
  const lineUnits: { x: number; yu: number; w: number; a: number; o: number }[] = [];
  let lab = false;
  if (mode === 'const' && M && M.length && sel) {
    const n = M.length;
    lab = n <= 10;
    const d = n <= 4 ? 28 : n <= 6 ? 24 : n <= 10 ? 21 : 15;
    const bw = lab ? Math.max(d, 36) : d, lh = lab ? 11 : 0;
    const salt = sel.id.length + (sel.k === 'practice' ? 7 : 0);
    const fh = Math.min(H - 6, lab ? 30 + n * 30 : 30 + n * 7.6);
    const lo: [number, number] = [2 + bw / 2, 3 + d / 2], hi: [number, number] = [98 - bw / 2, 3 + fh - d / 2 - lh];
    const sp = Math.sqrt((96 * fh) / n) * 0.8;
    const pts = constellation(M, salt, { lo, hi, sp, bw, d, lh, pad: 3, push: 0.3, iters: 240, stack: true });
    const by0 = Math.min(...pts.map((p) => p[1])) - d / 2;
    for (const p of pts) p[1] += 3 - by0;
    M.forEach((k, i) => { CS[k] = [pts[i][0], pts[i][1], d]; });
    for (const { a, b } of tree(pts)) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      lineUnits.push({ x: a[0], yu: a[1], w: Math.hypot(dx, dy), a: Math.atan2(dy, dx), o: plate ? 0 : 1 });
    }
  }

  type U = { x: number; yu: number; w: number; o: number };
  const P: Record<string, U & { cap: number; on: boolean }> = {};
  for (const k of ids) {
    let b: U;
    if (GR[k]) b = { x: GR[k][0], yu: GR[k][1], w: GR[k][2], o: 1 };
    else if (CS[k]) b = { x: CS[k][0], yu: CS[k][1], w: CS[k][2], o: 1 };
    else b = { x: T[k][0], yu: T[k][1], w: D0, o: M ? 0 : 1 };
    P[k] = { ...b, cap: GR[k] || (CS[k] && lab) ? 1 : 0, on: false };
  }

  let hs = H;
  if (mode === 'grid' && M && M.length) hs = Math.max(...M.map((k) => GR[k][1] + GR[k][2] / 2 + 12.3)) + 5;
  if (mode === 'const' && M && M.length) hs = Math.max(...M.map((k) => CS[k][1] + CS[k][2] / 2 + (lab ? 12 : 0))) + 5;

  const X: Record<string, U> = {};
  for (const p of data.pieces) for (let j = 1; j < p.setCount; j++) X[`${p.id}:${j}`] = { x: 50, yu: 10, w: 30, o: 0 };
  let here: U = { x: 50, yu: 10, w: 12, o: 0 };
  let sh = { tu: 0, hu: 0, o: 0 };
  let ptTop = 0, ctop = 0;

  if (plate && byId[plate]) {
    const pc = byId[plate];
    const pj = data.projects.find((p) => p.id === pc.project)!;
    const ks = pj.members, n = ks.length, r = pc.ratio;
    const curY = state.fromStrip || P[plate].o === 0 ? 0 : P[plate].yu;
    for (const k of ids) { P[k].o = 0; P[k].cap = 0; }
    let w: number, h: number, imgH: number, cols = 1;
    if (pc.setCount > 1) {
      cols = Math.min(pc.setCols, pc.setCount);
      const rows = Math.ceil(pc.setCount / cols);
      w = (92 - (cols - 1) * 3) / cols; h = w * fk(r); imgH = rows * h + (rows - 1) * 3;
    } else {
      w = Math.min(92, 118 / fk(r)); h = w * fk(r); imgH = h;
    }
    const sibRows = n > 1 ? (n > 7 ? 2 : 1) : 0, sibH = sibRows ? sibRows * 14 + 2 : 0;
    const cardOff = 13 + imgH + 4 + sibH;
    const sheetH = cardOff + 88 + (pc.description ? Math.min(40, pc.description.length / 6) : 0);
    const Y0 = Math.max(0, Math.min(hs - sheetH, curY - 22));
    hs = Math.max(hs, Y0 + sheetH + 4);
    if (pc.setCount > 1) {
      const x0 = 50 - (cols * w + (cols - 1) * 3) / 2;
      const cell = (i: number) => [x0 + (i % cols) * (w + 3) + w / 2, Y0 + 13 + Math.floor(i / cols) * (h + 3) + h / 2];
      const c0 = cell(0);
      P[plate] = { x: c0[0], yu: c0[1], w, o: 1, cap: 0, on: true };
      const wj = (j: number) => Math.min(w, (w * fk(r)) / fk(pc.setRatios[j] ?? r)); // taller images narrowed to fit the cell
      for (let j = 1; j < pc.setCount; j++) { const c = cell(j); X[`${plate}:${j}`] = { x: c[0], yu: c[1], w: wj(j), o: 1 }; }
    } else {
      P[plate] = { x: 50, yu: Y0 + 13 + h / 2, w, o: 1, cap: 0, on: true };
    }
    if (n > 1) {
      const per = Math.ceil(n / sibRows);
      ks.forEach((k, i) => {
        const rr = Math.floor(i / per), cc = i % per, inRow = Math.min(per, n - rr * per);
        const x = 50 + (cc - (inRow - 1) / 2) * 13.5, y = Y0 + 13 + imgH + 4 + 7 + rr * 14;
        if (k !== plate) P[k] = { x, yu: y, w: 12, o: 1, cap: 0, on: false };
        else here = { x, yu: y, w: 12, o: 1 };
      });
    }
    ptTop = Y0 + cardOff;
    ctop = Y0 + 0.5;
    sh = { tu: Y0 - 2, hu: sheetH + 4, o: 1 };
  }

  const A = 100 / hs;
  const toBox = (u: U): Box => ({ x: u.x, y: u.yu * A, w: u.w, o: u.o });
  const pieces: Record<string, PieceView> = {};
  for (const k of ids) pieces[k] = { ...toBox(P[k]), cap: P[k].cap, on: P[k].on };
  const extras: Record<string, Box> = {};
  for (const k of Object.keys(X)) extras[k] = toBox(X[k]);

  const orbs: View['orbs'] = {};
  const labels: View['labels'] = {};
  for (const p of data.projects) {
    const g = G[p.id];
    if (g.n > 1) orbs[p.id] = { x: g.cx, y: g.cy * A, w: 2 * g.R, d: 2 * g.R, o: sel || plate ? 0 : 1 };
    labels[p.id] = { x: g.cx, y: g.ly * A, o: sel || plate ? 0 : 1 };
  }

  const { title, sub } = titleFor(data, state, M);
  return {
    device: 'phone',
    mode: plate ? 'plate' : mode,
    shape,
    dense: false,
    aspect: hs / 100,
    pieces,
    extras,
    orbs,
    labels,
    lines: lineUnits.map((l) => ({ x: l.x, y: l.yu * A, w: l.w, a: l.a, o: l.o })),
    here: toBox(here),
    sheet: { top: sh.tu * A, h: sh.hu * A, o: sh.o },
    plate: plate && byId[plate] ? plateInfo(data, state, plate, ptTop * A, ctop * A) : null,
    title,
    sub,
  };
}
