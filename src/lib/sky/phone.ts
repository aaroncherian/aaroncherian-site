// The phone sky: one tall column, swipeable strip and filters, and a sheet that opens where you tapped.
// A port of the L4 phone design's layout logic.

import type { Box, PieceView, SkyData, SkyState, View } from './types';
import { PHONE_D0 } from './place';
import { layoutSet } from './set';
import { plateInfo, selection, titleFor } from './desktop';
import { scrapsPhone } from './scraps';

const D0 = PHONE_D0;
const fk = (r: number) => 0.968 / r + 0.032;

export function computePhone(data: SkyData, state: SkyState): View {
  const H = data.phoneHeight;
  const { sel, plate } = state;
  const byId = Object.fromEntries(data.pieces.map((p) => [p.id, p]));
  const ids = data.pieces.map((p) => p.id);
  // the overview: one scrap under another, pieces at their true shapes
  const S = scrapsPhone(data);
  const T: Record<string, [number, number]> = Object.fromEntries(ids.map((k) => [k, [S.pieces[k].x, S.pieces[k].y]]));
  const { M, mode } = selection(data, state);
  // pieces keep their real shape when a plate opens (switching every piece's shape at once made the page stutter)
  const shape = mode === 'grid' && !plate ? 'sq' : 'r';
  const inM = new Set(M ?? []);
  const FADE = 0.32; // a thread fades what isn't on it, but leaves the page readable behind the string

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

  // a collection or practice keeps the page as it is and fades whatever isn't in it
  const CS: Record<string, [number, number, number]> = {};
  const lineUnits: { x: number; yu: number; w: number; a: number; o: number }[] = [];
  const lab = false;

  type U = { x: number; yu: number; w: number; o: number };
  const P: Record<string, U & { cap: number; on: boolean }> = {};
  for (const k of ids) {
    let b: U;
    if (GR[k]) b = { x: GR[k][0], yu: GR[k][1], w: GR[k][2], o: 1 };
    else if (CS[k]) b = { x: CS[k][0], yu: CS[k][1], w: CS[k][2], o: 1 };
    else b = { x: T[k][0], yu: T[k][1], w: S.pieces[k].w, o: !M ? 1 : mode === 'const' ? (inM.has(k) ? 1 : FADE) : 0 };
    P[k] = { ...b, cap: GR[k] || (CS[k] && lab) ? 1 : 0, on: false };
  }

  let hs = H;
  if (mode === 'grid' && M && M.length) hs = Math.max(...M.map((k) => GR[k][1] + GR[k][2] / 2 + 12.3)) + 5;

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
    let w = 0, h = 0, imgH: number;
    const set = pc.setCount > 1
      ? layoutSet(Array.from({ length: pc.setCount }, (_, j) => pc.setRatios[j] ?? r), Math.min(pc.setCols, pc.setCount), 3, 92)
      : null;
    if (set) {
      imgH = set.height;
    } else {
      w = Math.min(92, 118 / fk(r)); h = w * fk(r); imgH = h;
    }
    const sibRows = n > 1 ? (n > 7 ? 2 : 1) : 0, sibH = sibRows ? sibRows * 14 + 2 : 0;
    const cardOff = 13 + imgH + 4 + sibH;
    const sheetH = cardOff + 88 + (pc.description ? Math.min(40, pc.description.length / 6) : 0);
    const Y0 = Math.max(0, Math.min(hs - sheetH, curY - 22));
    hs = Math.max(hs, Y0 + sheetH + 4);
    if (set) {
      const cell = (j: number) => ({ x: 50 + set.cells[j].x, yu: Y0 + 13 + set.cells[j].y, w: set.cells[j].w, o: 1 });
      P[plate] = { ...cell(0), cap: 0, on: true };
      for (let j = 1; j < pc.setCount; j++) X[`${plate}:${j}`] = cell(j);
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
  const scraps: View['scraps'] = {};
  const notes: View['notes'] = {};
  for (const p of data.projects) {
    const has = mode === 'const' ? p.members.some((k) => inM.has(k)) : true;
    const show = plate || mode === 'grid' ? 0 : mode === 'const' ? (has ? 1 : 0.55) : 1;
    const l = S.labels[p.id], sc = S.scraps[p.id];
    labels[p.id] = { x: l.x, y: l.y * A, o: show, r: l.r, mw: l.mw };
    scraps[p.id] = { x: sc.x, y: sc.y * A, w: sc.w, h: sc.h * A, r: sc.r, o: show };
    const nt = S.notes[p.id];
    if (nt) notes[p.id] = { x: nt.x, y: nt.y * A, o: show, r: nt.r, mw: nt.mw };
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
    scraps,
    notes,
    lines: lineUnits.map((l) => ({ x: l.x, y: l.yu * A, w: l.w, a: l.a, o: l.o })),
    here: toBox(here),
    sheet: { top: sh.tu * A, h: sh.hu * A, o: sh.o },
    plate: plate && byId[plate] ? plateInfo(data, state, plate, ptTop * A, ctop * A) : null,
    title,
    sub,
  };
}
