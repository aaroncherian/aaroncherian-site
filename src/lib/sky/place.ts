// Where each project system sits on the sky.
// Desktop: positions are pinned in projects.csv (sky_x, sky_y); new projects are dropped into free space.
// Phone: always packed automatically, top to bottom, in projects.csv order.

export const DESK_H = 62.5; // the desktop sky is 100 units wide and 62.5 tall (16:10)
export const DESK_D0 = 6; // circle size on the desktop sky
export const PHONE_D0 = 13; // circle size on the phone sky
const DESK_CHAR = 0.6; // rough width of one label character, desktop units
const PHONE_CHAR = 1.96;

const longest = (label: string) => Math.max(...label.split('\n').map((l) => l.length));

/** Ring radius for a project with n pieces and this label (desktop units). */
export function deskRadius(n: number, label: string): number {
  const lw = longest(label) * DESK_CHAR;
  if (n >= 3) return Math.max(lw / 2 + DESK_D0 / 2 + 1.2, (DESK_D0 + 1.2) / (2 * Math.sin(Math.PI / n)));
  if (n === 2) return lw / 2 + DESK_D0 / 2 + 1.2;
  return 0;
}

/** Ring radius on the phone. */
export function phoneRadius(n: number, label: string): number {
  const lw = longest(label) * PHONE_CHAR;
  if (n >= 3) return Math.max(lw / 2 + PHONE_D0 / 2 + (n === 3 ? 3 : 2), (PHONE_D0 + 2.5) / (2 * Math.sin(Math.PI / n)));
  if (n === 2) return lw / 2 + PHONE_D0 / 2 + 2;
  return 0;
}

export interface PlaceInput {
  id: string;
  n: number;
  label: string;
  at?: [number, number]; // desktop units, if pinned
}

/** Footprint radius of a system on the desktop sky, and how far its packing centre sits below its centre. */
function deskFoot(s: PlaceInput) {
  const R = deskRadius(s.n, s.label);
  return { F: s.n > 1 ? R + DESK_D0 / 2 + 0.6 : 5.6, drop: s.n === 1 ? 2 : 0 };
}

/**
 * Desktop positions. Pinned systems stay put (unless relaxAll), unpinned ones go into the
 * roomiest free spot, then everything that may move is nudged apart.
 */
export function placeDesktop(systems: PlaceInput[], relaxAll = false): Record<string, [number, number]> {
  const H = DESK_H;
  const S = systems.map((s) => ({ ...s, ...deskFoot(s), x: 0, y: 0, fixed: !!s.at && !relaxAll, placed: !!s.at }));
  for (const s of S) if (s.at) { s.x = s.at[0]; s.y = s.at[1] + s.drop; }
  // drop each unpinned system into the spot with the most clearance
  for (const s of S) {
    if (s.placed) continue;
    let best: [number, number, number] | null = null;
    for (let x = s.F + 0.5; x <= 100 - s.F - 0.5; x += 0.5) {
      for (let y = s.F + 0.3; y <= H - s.F - 0.3; y += 0.5) {
        let clear = Infinity;
        for (const o of S) if (o.placed) clear = Math.min(clear, Math.hypot(o.x - x, o.y - y) - o.F - s.F);
        if (!best || clear > best[2]) best = [x, y, clear];
      }
    }
    if (best) { s.x = best[0]; s.y = best[1]; }
    else { s.x = 50; s.y = H / 2; }
    s.placed = true;
  }
  // nudge apart anything that can move
  for (let it = 0; it < 600; it++) {
    let moved = false;
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const a = S[i], b = S[j];
      if (a.fixed && b.fixed) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.01;
      const need = a.F + b.F + 1.6;
      if (d < need) {
        moved = true;
        const p = (need - d) * 0.5;
        const wa = a.fixed ? 0 : b.fixed ? 1 : 0.5, wb = 1 - wa;
        a.x -= (dx / d) * p * wa; a.y -= (dy / d) * p * wa;
        b.x += (dx / d) * p * wb; b.y += (dy / d) * p * wb;
      }
    }
    for (const s of S) if (!s.fixed) {
      s.x = Math.min(100 - s.F - 0.5, Math.max(s.F + 0.5, s.x));
      s.y = Math.min(H - s.F - 0.3, Math.max(s.F + 0.3, s.y));
    }
    if (!moved) break;
  }
  const out: Record<string, [number, number]> = {};
  for (const s of S) out[s.id] = [+s.x.toFixed(1), +(s.y - s.drop).toFixed(1)];
  return out;
}

/** Smallest gap between two systems on the desktop sky (negative = overlapping). */
export function desktopOverlaps(systems: PlaceInput[], at: Record<string, [number, number]>): { a: string; b: string; gap: number }[] {
  const S = systems.map((s) => ({ id: s.id, ...deskFoot(s), x: at[s.id][0], y: at[s.id][1] }));
  const out: { a: string; b: string; gap: number }[] = [];
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    const a = S[i], b = S[j];
    const gap = Math.hypot(b.x - a.x, b.y + b.drop - a.y - a.drop) - a.F - b.F;
    if (gap < 0.8) out.push({ a: a.id, b: b.id, gap });
  }
  return out;
}

/** Phone positions: packed down the page, in order, staying roughly under the previous one. */
export function placePhone(systems: PlaceInput[]): { at: Record<string, [number, number]>; height: number } {
  const D = PHONE_D0;
  const placed: { x: number; cy: number; F: number }[] = [];
  const at: Record<string, [number, number]> = {};
  let prevX = 70;
  for (const s of systems) {
    const R = phoneRadius(s.n, s.label);
    const F = s.n > 1 ? R + D / 2 + 1.5 : 12.5;
    const off = s.n === 1 ? 5 : 0;
    let best: { x: number; y: number; score: number } | null = null;
    for (let x = F + 1; x <= 100 - F - 1; x += 0.5) {
      let y = F + 2;
      for (let guard = 0; guard < 4000; guard++) {
        if (!placed.some((p) => Math.hypot(p.x - x, p.cy - y) < p.F + F + 2.5)) break;
        y += 0.5;
      }
      const score = y - Math.abs(x - prevX) * 0.12;
      if (!best || score < best.score) best = { x, y, score };
    }
    const b = best ?? { x: 50, y: F + 2, score: 0 };
    at[s.id] = [+b.x.toFixed(1), +(b.y - off).toFixed(1)];
    placed.push({ x: b.x, cy: b.y, F });
    prevX = b.x;
  }
  const height = placed.length ? Math.max(...placed.map((p) => p.cy + p.F)) + 3 : 60;
  return { at, height: +height.toFixed(1) };
}
