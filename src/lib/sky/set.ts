// How the images of a set are arranged when it opens (desktop and phone).
// The first image sets the size. Every other image gets the same area as the first, so a card
// turned on its side comes out the same size as the others; none is wider than its column.
// A row is as tall as its tallest image; the others sit in the middle of the row.

const fk = (r: number) => 0.968 / r + 0.032; // frame height / frame width for an image of ratio r

export interface SetCell {
  x: number; // centre, from the centre of the whole set
  y: number; // centre, from the top of the set
  w: number; // frame width
}

/** Same area as the first image, but never wider than a column (units of column width). */
export const setScale = (r: number, r0: number) => Math.min(1, Math.sqrt(r / r0));

export function layoutSet(ratios: number[], cols: number, gap: number, maxW: number, maxH = Infinity) {
  const n = ratios.length, rows = Math.ceil(n / cols), r0 = ratios[0];
  const unitW = ratios.map((r) => setScale(r, r0));
  const unitH = ratios.map((r, j) => unitW[j] * fk(r));
  const rowH = Array.from({ length: rows }, (_, k) => Math.max(...unitH.slice(k * cols, (k + 1) * cols)));
  const sumH = rowH.reduce((a, b) => a + b, 0);
  const w = Math.min((maxW - (cols - 1) * gap) / cols, (maxH - (rows - 1) * gap) / sumH);
  const width = cols * w + (cols - 1) * gap, height = sumH * w + (rows - 1) * gap;
  const cells: SetCell[] = [];
  let top = 0;
  for (let k = 0; k < rows; k++) {
    for (let c = 0; c < cols && k * cols + c < n; c++) {
      cells.push({ x: c * (w + gap) + w / 2 - width / 2, y: top + (rowH[k] * w) / 2, w: unitW[k * cols + c] * w });
    }
    top += rowH[k] * w + gap;
  }
  return { cells, width, height };
}
