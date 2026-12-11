// Makes the images the site needs from files it can't show directly, into media-cache/:
//   - every page of each PDF in media/, as a PNG   → media-cache/pdf/<folder>/<name>.png (or <name>-p1.png, -p2.png …)
//   - for each video in media/:
//       a still frame (JPG), shown while it loads  → media-cache/video/<folder>/<name>.jpg
//         (skipped when you've put your own still beside the video, e.g. gait.mp4 + gait.jpg)
//       a small silent loop (MP4) that moves on the sky like a GIF → media-cache/video/<folder>/<name>.loop.mp4
//         (skipped when you've put your own GIF beside it, e.g. gait.mp4 + gait.gif)
//     the full video plays when the piece is opened
// Runs by itself before `npm run dev`, `npm run check` and `npm run build`, and whenever a PDF or
// video is added or replaced while `npm run dev` is running. Only files that changed are redone.
// media-cache/ is generated: it's safe to delete, and it isn't saved to git.

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { imageSize } from 'image-size';

export const CACHE_DIR = 'media-cache';
export const VIDEO_RE = /\.(mp4|webm|mov|m4v)$/i;
const STILL_RE = /\.(jpe?g|png|webp|avif|gif)$/i;
const LONG_SIDE = 2400; // pixels on the longer side of each PDF page
const STILL_AT = 1; // seconds into a video for its still (the first frame is often black)
const LOOP_MAX = 20; // seconds: longer videos loop their first 20 s on the sky
const LOOP_SIDE = 640; // pixels on the longer side of the loop

function* walk(dir: string): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) yield* walk(p);
    else yield p;
  }
}

const stemOf = (file: string) => path.basename(file).replace(/\.[^.]+$/, '');
const newer = (made: string[], src: string) => made.length > 0 && made.every((p) => fs.statSync(p).mtimeMs >= fs.statSync(src).mtimeMs);

/** The PNGs already made for one PDF (stem.png, or stem-p1.png, stem-p2.png …). */
export function renderedPages(cacheFolder: string, stem: string): string[] {
  if (!fs.existsSync(cacheFolder)) return [];
  const one = path.join(cacheFolder, `${stem}.png`);
  if (fs.existsSync(one)) return [one];
  const pages: string[] = [];
  for (let i = 1; fs.existsSync(path.join(cacheFolder, `${stem}-p${i}.png`)); i++) pages.push(path.join(cacheFolder, `${stem}-p${i}.png`));
  return pages;
}

/** The still made for one video, if there is one. */
export function videoStill(cacheFolder: string, stem: string): string | null {
  const p = path.join(cacheFolder, `${stem}.jpg`);
  return fs.existsSync(p) ? p : null;
}

/** The small looping clip made for one video, if there is one. */
export function videoLoop(cacheFolder: string, stem: string): string | null {
  const p = path.join(cacheFolder, `${stem}.loop.mp4`);
  return fs.existsSync(p) ? p : null;
}

async function ffmpegPath() {
  return ((await import('@ffmpeg-installer/ffmpeg')) as unknown as { default: { path: string } }).default.path;
}

async function renderPdf(file: string, outDir: string, stem: string, existing: string[]): Promise<number> {
  const { pdf } = await import('pdf-to-img');
  // measure the first page at 1x, then draw every page at a size that suits it
  const probe = await pdf(file, { scale: 1 });
  const first = imageSize(await probe.getPage(1));
  await probe.destroy();
  const scale = Math.min(12, LONG_SIDE / Math.max(first.width ?? 600, first.height ?? 600));
  const doc = await pdf(file, { scale });
  for (const p of existing) fs.rmSync(p);
  fs.mkdirSync(outDir, { recursive: true });
  let i = 0;
  for await (const png of doc) {
    i++;
    fs.writeFileSync(path.join(outDir, doc.length === 1 ? `${stem}.png` : `${stem}-p${i}.png`), png);
  }
  return i;
}

async function grabStill(file: string, out: string) {
  const ffmpeg = await ffmpegPath();
  const run = promisify(execFile);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = out + '.part.jpg';
  for (const at of [STILL_AT, 0]) {
    // -ss before -i jumps straight there; a video shorter than that gives no frame, so try 0
    await run(ffmpeg, ['-v', 'error', '-ss', String(at), '-i', file, '-frames:v', '1', '-q:v', '2', '-y', tmp]).catch(() => {});
    if (fs.existsSync(tmp) && fs.statSync(tmp).size > 0) {
      fs.renameSync(tmp, out);
      return;
    }
  }
  fs.rmSync(tmp, { force: true });
  throw new Error('ffmpeg could not read a frame from it');
}

async function makeLoop(file: string, out: string) {
  const ffmpeg = await ffmpegPath();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = out.replace(/\.mp4$/, '.part.mp4');
  const fit = `scale='if(gte(iw,ih),min(${LOOP_SIDE},iw),-2)':'if(gte(iw,ih),-2,min(${LOOP_SIDE},ih))'`;
  await promisify(execFile)(ffmpeg, [
    '-v', 'error', '-i', file, '-t', String(LOOP_MAX), '-an',
    '-vf', `${fit},fps=24`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-y', tmp,
  ]);
  fs.renameSync(tmp, out);
}

/** Makes whatever is missing or out of date in media-cache/. Returns what it did. */
export async function makeStills(root = process.cwd(), log: (s: string) => void = console.log) {
  const mediaDir = path.join(root, 'media');
  const cacheRoot = path.join(root, CACHE_DIR);
  const all = [...walk(mediaDir)];
  let made = 0;
  const failed: string[] = [];
  const shown = (file: string) => 'media/' + path.relative(mediaDir, file).split(path.sep).join('/');
  for (const file of all) {
    const rel = path.relative(mediaDir, path.dirname(file));
    const stem = stemOf(file);
    try {
      if (/\.pdf$/i.test(file)) {
        const outDir = path.join(cacheRoot, 'pdf', rel);
        const existing = renderedPages(outDir, stem);
        if (newer(existing, file)) continue;
        const n = await renderPdf(file, outDir, stem, existing);
        made++;
        log(`  pdf → images: ${shown(file)} (${n} page${n === 1 ? '' : 's'})`);
      } else if (VIDEO_RE.test(file)) {
        // your own still (or GIF) beside the video wins
        const own = all.find((f) => f !== file && path.dirname(f) === path.dirname(file) && STILL_RE.test(f) && stemOf(f).toLowerCase() === stem.toLowerCase());
        const still = path.join(cacheRoot, 'video', rel, `${stem}.jpg`);
        const loop = path.join(cacheRoot, 'video', rel, `${stem}.loop.mp4`);
        const did: string[] = [];
        if (!own && !newer(fs.existsSync(still) ? [still] : [], file)) { await grabStill(file, still); did.push('still'); }
        if (!/\.gif$/i.test(own ?? '') && !newer(fs.existsSync(loop) ? [loop] : [], file)) { await makeLoop(file, loop); did.push('loop'); }
        if (did.length) { made++; log(`  video → ${did.join(' + ')}: ${shown(file)}`); }
      }
    } catch (e) {
      failed.push(`${shown(file)}: ${(e as Error).message.split('\n')[0]}`);
    }
  }
  for (const f of failed) log(`  ! couldn't make an image from ${f}`);
  return { made, failed };
}
