// The focus and zoom columns: which part of a picture a circle on the sky shows.
// Used by the page (CSS values) and by scripts/lib/stills.ts (to cut a sharp loop for a zoomed video).

export interface Framing {
  fx: number; // CSS object-position / transform-origin, % across
  fy: number; // … and % down
  zoom: number;
}

/**
 * The circle (a square) is centred on the focus point, zoomed in by `zoom`, without ever showing
 * past the edge of the picture.
 */
export function circleFraming(ratio: number, focus?: { x: number; y: number }, zoom = 1): Framing {
  const axis = (centre: number, visible: number) => {
    const w = visible / zoom; // share of the picture the circle shows along this axis
    if (w >= 1) return 50;
    return +(Math.min(1, Math.max(0, (centre / 100 - w / 2) / (1 - w))) * 100).toFixed(2);
  };
  const c = focus ?? { x: 50, y: 50 };
  return { fx: axis(c.x, Math.min(1, 1 / ratio)), fy: axis(c.y, Math.min(1, ratio)), zoom };
}

/** The square of the picture the circle shows, in pixels of a width × height picture. */
export function circleSquare(width: number, height: number, f: Framing) {
  const side = Math.min(width, height) / f.zoom;
  const range = (size: number, pos: number) => {
    const w = side / size; // share of this axis that's visible
    return Math.round(size * (pos / 100) * (1 - w)); // start of the visible range
  };
  return { x: range(width, f.fx), y: range(height, f.fy), side: Math.floor(side) };
}
