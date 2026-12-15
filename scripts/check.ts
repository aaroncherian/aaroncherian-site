// npm run check            — check the spreadsheets, pages and media; list what's left to do
// npm run check -- --media — also list every media file still to add, and where it goes
// npm run check -- --all   — list every to-do (missing descriptions too)
// (the build runs this with --quiet and stops if there are errors)

import fs from 'node:fs';
import path from 'node:path';
import { loadContent, MEDIA_DIR, PAGES_DIR, WRITING_DIR, resolveMedia, type Issue, type MediaItem } from '../src/lib/content';
import { skyPositions } from '../src/lib/skydata';
import { desktopOverlaps } from '../src/lib/sky/place';
import { makeCircleLoops, makeStills } from './lib/stills';

const args = new Set(process.argv.slice(2));
const quiet = args.has('--quiet');
const showMedia = args.has('--media') || args.has('--all');
const showAll = args.has('--all');
const tty = process.stdout.isTTY;
const c = (code: number, s: string) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = (s: string) => c(31, s), yellow = (s: string) => c(33, s), dim = (s: string) => c(2, s), green = (s: string) => c(32, s), bold = (s: string) => c(1, s);

const say = (s: string) => (!quiet || s.includes('!')) && console.log(s);
await makeStills(process.cwd(), say); // PDF pages, video stills and loops → media-cache/
let content = loadContent();
if (await makeCircleLoops(content.circleJobs, say)) content = loadContent(); // sharp loops for zoomed video circles
const issues: Issue[] = [...content.issues];
const used = new Set<string>(); // every media file something points at
const use = (m: MediaItem) => [m.still, m.video, m.audio, m.pdf].forEach((f) => f && used.add(path.resolve(f.abs)));
content.pieces.forEach((p) => p.media.forEach(use));

// project pages (content/pages/*.mdx)
if (fs.existsSync(PAGES_DIR)) {
  for (const f of fs.readdirSync(PAGES_DIR).filter((f: string) => /\.mdx?$/.test(f))) {
    const id = f.replace(/\.mdx?$/, '');
    const file = `pages/${f}`;
    const text = fs.readFileSync(path.join(PAGES_DIR, f), 'utf8');
    const lineOf = (i: number) => text.slice(0, i).split('\n').length;
    const pj = content.project[id];
    if (!pj) {
      issues.push({ level: 'error', file, message: `there's no project "${id}" in projects.csv for this page.` });
      continue;
    }
    if (pj.type !== 'story') issues.push({ level: 'warning', file, message: `project "${id}" has type "${pj.type}"; set it to story in projects.csv to link this page from the sky.` });
    for (const m of text.matchAll(/<Section\b([^>]*)>/g)) {
      const pieces = m[1].match(/pieces\s*=\s*"([^"]*)"/)?.[1] ?? '';
      if (!/\bid\s*=\s*"[^"]+"/.test(m[1])) issues.push({ level: 'error', file, line: lineOf(m.index!), message: `a <Section> needs an id="…".` });
      for (const p of pieces.split(',').map((s: string) => s.trim()).filter(Boolean)) {
        if (!content.piece[p]) issues.push({ level: 'error', file, line: lineOf(m.index!), message: `<Section pieces="${p}">: no piece with that id in pieces.csv.` });
        else if (content.piece[p].project !== id) issues.push({ level: 'warning', file, line: lineOf(m.index!), message: `"${p}" belongs to ${content.piece[p].project}, not ${id}.` });
      }
    }
    for (const m of text.matchAll(/<Study\b[^>]*\bpiece\s*=\s*"([^"]+)"/g)) {
      if (!content.piece[m[1]]) issues.push({ level: 'error', file, line: lineOf(m.index!), message: `<Study piece="${m[1]}">: no piece with that id in pieces.csv.` });
    }
    for (const m of text.matchAll(/<(?:Figure|Column)\b[^>]*\bsrc\s*=\s*"([^"]+)"/g)) {
      const src = m[1];
      const item = resolveMedia('', src.includes('/') ? src : `misc/${src}`);
      use(item);
      if (!item.still && !item.video) issues.push({ level: 'todo', file, line: lineOf(m.index!), message: `figure "${src}" not found yet: add ${item.expected}` });
    }
    for (const m of text.matchAll(/<Column\b[^>]*\baudio\s*=\s*"([^"]+)"/g)) {
      const src = m[1];
      const item = resolveMedia('', src.includes('/') ? src : `misc/${src}`);
      use(item);
      if (!item.audio) issues.push({ level: 'todo', file, line: lineOf(m.index!), message: `sound "${src}" not found yet: add media/${src}.mp3` });
    }
    // the hero line, without any # comment after it
    const hero = text.match(/^hero:\s*(.+)$/m)?.[1]?.replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '');
    if (hero && !content.piece[hero]) {
      const item = resolveMedia(id, hero);
      use(item);
      if (!item.still && !item.video) issues.push({ level: 'todo', file, message: `hero "${hero}" not found yet: add ${item.expected}` });
    }
  }
}

// long-form pages (content/writing/*.mdx)
const writingIds = new Set<string>();
if (fs.existsSync(WRITING_DIR)) {
  for (const f of fs.readdirSync(WRITING_DIR).filter((f: string) => /\.mdx?$/.test(f))) {
    const file = `writing/${f}`;
    writingIds.add(f.replace(/\.mdx?$/, ''));
    const text = fs.readFileSync(path.join(WRITING_DIR, f), 'utf8');
    const lineOf = (i: number) => text.slice(0, i).split('\n').length;
    const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
    const field = (k: string) => front.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1]?.replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '');
    if (!field('title')) issues.push({ level: 'error', file, message: 'needs a title: at the top (between the --- lines).' });
    const pj = field('project'), pc = field('piece');
    if (pj && !content.project[pj]) issues.push({ level: 'error', file, message: `project: "${pj}" isn't in projects.csv.` });
    if (pc && !content.piece[pc]) issues.push({ level: 'error', file, message: `piece: "${pc}" isn't in pieces.csv.` });
    for (const m of text.matchAll(/<(?:Plate|Figure)\b[^>]*\bsrc\s*=\s*"([^"]+)"/g)) {
      const src = m[1];
      const item = resolveMedia('', src.includes('/') ? src : `misc/${src}`);
      use(item);
      if (!item.still && !item.video) issues.push({ level: 'todo', file, line: lineOf(m.index!), message: `figure "${src}" not found yet: add ${item.expected}` });
    }
  }
}
// a piece whose link points at a long-form page that doesn't exist
for (const p of content.pieces) {
  const w = p.link?.match(/^\/writing\/([^/#?]+)/)?.[1];
  if (w && !writingIds.has(w)) issues.push({ level: 'warning', file: 'pieces.csv', message: `"${p.id}" links to /writing/${w}/ but there's no content/writing/${w}.mdx.` });
}

// files in media/ that nothing uses yet
const unused: string[] = [];
const walkMedia = (dir: string) => {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkMedia(p);
    else if (!used.has(path.resolve(p))) unused.push('media/' + path.relative(MEDIA_DIR, p).split(path.sep).join('/'));
  }
};
walkMedia(MEDIA_DIR);

// does anything overlap on the desktop sky?
const { inputs, desk } = skyPositions(content);
for (const o of desktopOverlaps(inputs, desk)) {
  issues.push({ level: 'warning', file: 'projects.csv', message: `"${o.a}" and "${o.b}" sit very close on the sky (gap ${o.gap.toFixed(1)}). Run \`npm run layout\` to space them out.` });
}

// ---------- report ----------
const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');
const todos = issues.filter((i) => i.level === 'todo');
const mediaTodos = todos.filter((i) => /not found yet|no media listed/.test(i.message));
const textTodos = todos.filter((i) => /no description/.test(i.message));
const otherTodos = todos.filter((i) => !mediaTodos.includes(i) && !textTodos.includes(i));
const where = (i: Issue) => dim(`${i.file}${i.line ? `:${i.line}` : ''}`);
const print = (i: Issue, mark: string) => console.log(`  ${mark} ${where(i)}  ${i.message}`);

if (!quiet) {
  console.log(bold(`\n${content.pieces.length} pieces · ${content.projects.length} projects · ${content.collections.length} collections`));
  const withMedia = content.pieces.filter((p) => p.media.length && p.media.every((m) => m.still || m.video)).length;
  console.log(dim(`${withMedia} of ${content.pieces.length} pieces have all their media · ${content.pieces.filter((p) => p.description).length} have a description\n`));
}
if (errors.length) {
  console.log(red(bold(`${errors.length} error${errors.length > 1 ? 's' : ''} (fix these; the site won't build):`)));
  errors.forEach((i) => print(i, red('✗')));
  console.log('');
}
if (warnings.length && !quiet) {
  console.log(yellow(bold(`${warnings.length} warning${warnings.length > 1 ? 's' : ''}:`)));
  warnings.forEach((i) => print(i, yellow('!')));
  console.log('');
}
if (!quiet) {
  if (otherTodos.length) {
    console.log(bold('To do:'));
    otherTodos.forEach((i) => print(i, '·'));
    console.log('');
  }
  if (mediaTodos.length) {
    console.log(bold(`Media still to add: ${mediaTodos.length}`) + (showMedia ? '' : dim('  (npm run check -- --media to list them)')));
    if (showMedia) mediaTodos.forEach((i) => print(i, '·'));
  }
  if (unused.length) {
    console.log(bold(`In media/ but not used yet: ${unused.length}`) + dim('  (list them in a row of pieces.csv, or remove them)'));
    unused.forEach((f) => console.log(`  · ${f}`));
  }
  if (textTodos.length) {
    console.log(bold(`Descriptions still to write: ${textTodos.length}`) + (showAll ? '' : dim('  (npm run check -- --all to list them)')));
    if (showAll) textTodos.forEach((i) => print(i, '·'));
  }
  if (!errors.length) console.log(green('\n✓ Everything the site needs is in order.') + (mediaTodos.length ? dim(' Missing media shows as placeholders.') : ''));
} else if (!errors.length) {
  console.log(dim(`content ok · ${warnings.length} warnings · ${mediaTodos.length} media still to add (npm run check for details)`));
}
process.exit(errors.length ? 1 : 0);
