// Turns every PDF in media/ into PNG images the site can show, one per page, in media-cache/.
// Runs by itself before `npm run dev`, `npm run check` and `npm run build`, and whenever a PDF
// is added or changed while `npm run dev` is running. Only PDFs that changed are redrawn.
// media-cache/ is generated: it's safe to delete, and it isn't saved to git.

import fs from 'node:fs';
import path from 'node:path';
import { imageSize } from 'image-size';

export const CACHE_DIR = 'media-cache';
const LONG_SIDE = 2400; // pixels on the longer side of each rendered page

function* walk(dir: string): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) yield* walk(p);
    else if (/\.pdf$/i.test(ent.name)) yield p;
  }
}

/** The PNGs already made for one PDF (stem.png, or stem-p1.png, stem-p2.png …). */
export function renderedPages(cacheFolder: string, stem: string): string[] {
  if (!fs.existsSync(cacheFolder)) return [];
  const one = path.join(cacheFolder, `${stem}.png`);
  if (fs.existsSync(one)) return [one];
  const pages: string[] = [];
  for (let i = 1; fs.existsSync(path.join(cacheFolder, `${stem}-p${i}.png`)); i++) pages.push(path.join(cacheFolder, `${stem}-p${i}.png`));
  return pages;
}

export async function renderPdfs(root = process.cwd(), log: (s: string) => void = console.log) {
  const mediaDir = path.join(root, 'media');
  const cacheRoot = path.join(root, CACHE_DIR);
  let made = 0;
  const failed: string[] = [];
  for (const file of walk(mediaDir)) {
    const rel = path.relative(mediaDir, path.dirname(file));
    const outDir = path.join(cacheRoot, 'pdf', rel);
    const stem = path.basename(file).replace(/\.pdf$/i, '');
    const existing = renderedPages(outDir, stem);
    const srcTime = fs.statSync(file).mtimeMs;
    if (existing.length && existing.every((p) => fs.statSync(p).mtimeMs >= srcTime)) continue;
    try {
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
      made++;
      log(`  pdf → images: media/${path.join(rel, path.basename(file)).split(path.sep).join('/')} (${i} page${i === 1 ? '' : 's'})`);
    } catch (e) {
      failed.push(`${path.basename(file)}: ${(e as Error).message}`);
    }
  }
  for (const f of failed) log(`  ! couldn't turn ${f} into images`);
  return { made, failed };
}
