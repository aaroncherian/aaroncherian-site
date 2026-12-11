// Turns media files (found by src/lib/content.ts) into URLs the browser can load.
// Photos are resized and converted to WebP at build time; GIFs, SVGs and videos are served as they are.

import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import type { MediaFile, MediaItem } from './content';

const images = import.meta.glob<{ default: ImageMetadata }>(
  // media-cache/ holds PDF pages (PNG) and video stills (JPG), made by scripts/lib/stills.ts
  ['/media/**/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP,AVIF}', '/media-cache/**/*.{png,jpg}'],
  { eager: true },
);
// PDFs aren't listed: they're shown as their drawn pages, so the PDF files themselves aren't shipped
const files = import.meta.glob<string>(
  ['/media/**/*.{gif,svg,mp4,webm,mov,m4v,GIF,SVG,MP4,WEBM,MOV,M4V}', '/media-cache/**/*.loop.mp4'],
  { eager: true, query: '?url', import: 'default' },
);

export interface Img {
  src: string;
  full: string;
  width: number;
  height: number;
}

/** A small version for the sky and a large one for plates and pages. */
export async function img(file: MediaFile | undefined, small = 480, large = 1800): Promise<Img | null> {
  if (!file) return null;
  const key = '/' + file.rel;
  const meta = images[key]?.default;
  if (meta) {
    const s = await getImage({ src: meta, width: Math.min(small, meta.width), format: 'webp' });
    const l = await getImage({ src: meta, width: Math.min(large, meta.width), format: 'webp' });
    return { src: s.src, full: l.src, width: meta.width, height: meta.height };
  }
  const url = files[key];
  if (url) return { src: url, full: url, width: file.width ?? 1000, height: file.height ?? 1000 };
  return null;
}

export function fileUrl(file: MediaFile | undefined): string | null {
  if (!file) return null;
  return files['/' + file.rel] ?? null;
}

/**
 * CSS for the focus and zoom columns: the circle (a square) is centred on the focus point,
 * zoomed in by `zoom`, without ever showing past the edge of the picture.
 * Returns the --fx/--fy values for object-position and transform-origin (see sky.css).
 */
export function circleFraming(ratio: number, focus?: { x: number; y: number }, zoom = 1) {
  const axis = (centre: number, visible: number) => {
    const w = visible / zoom; // share of the picture the circle shows along this axis
    if (w >= 1) return 50;
    return +(Math.min(1, Math.max(0, (centre / 100 - w / 2) / (1 - w))) * 100).toFixed(2);
  };
  const c = focus ?? { x: 50, y: 50 };
  return { fx: axis(c.x, Math.min(1, 1 / ratio)), fy: axis(c.y, Math.min(1, ratio)) };
}

export interface Shown {
  img: Img | null;
  video: string | null; // the full video, played when the piece is opened
  loop: string | null; // a small silent loop that moves on the sky like a GIF
  ratio: number;
}

export async function show(item: MediaItem | undefined, fallbackRatio: number, small?: number, large?: number): Promise<Shown> {
  const i = await img(item?.still, small, large);
  const video = fileUrl(item?.video);
  const ratio = i && i.width && i.height ? i.width / i.height : fallbackRatio;
  return { img: i, video, loop: fileUrl(item?.loop), ratio };
}

const KIND_LABEL: Record<string, string> = {
  photo: 'Photo', map: 'Map', video: 'Video', gif: 'GIF', illustration: 'Illustration', poster: 'Poster',
  explainer: 'Explainer', essay: 'Essay', card: 'Card', image: 'Image', render: 'Render', print: 'Print',
};
export const kindLabel = (k: string) => KIND_LABEL[k] ?? k.charAt(0).toUpperCase() + k.slice(1);
