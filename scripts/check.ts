// npm run check            — check the spreadsheets, pages and media; list what's left to do
// npm run check -- --media — also list every media file still to add, and where it goes
// npm run check -- --all   — list every to-do (missing descriptions too)
// (the build runs this with --quiet and stops if there are errors)

import fs from 'node:fs';
import path from 'node:path';
import { loadContent, PAGES_DIR, resolveMedia, type Issue } from '../src/lib/content';
import { skyPositions } from '../src/lib/skydata';
import { desktopOverlaps } from '../src/lib/sky/place';
import { renderPdfs } from './lib/pdf';

const args = new Set(process.argv.slice(2));
const quiet = args.has('--quiet');
const showMedia = args.has('--media') || args.has('--all');
const showAll = args.has('--all');
const tty = process.stdout.isTTY;
const c = (code: number, s: string) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = (s: string) => c(31, s), yellow = (s: string) => c(33, s), dim = (s: string) => c(2, s), green = (s: string) => c(32, s), bold = (s: string) => c(1, s);

await renderPdfs(process.cwd(), (s) => (!quiet || s.includes('!')) && console.log(s)); // PDFs in media/ → images in media-cache/
const content = loadContent();
const issues: Issue[] = [...content.issues];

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
    for (const m of text.matchAll(/<Figure\b[^>]*\bsrc\s*=\s*"([^"]+)"/g)) {
      const src = m[1];
      const item = resolveMedia('', src.includes('/') ? src : `misc/${src}`);
      if (!item.still && !item.video) issues.push({ level: 'todo', file, line: lineOf(m.index!), message: `figure "${src}" not found yet: add ${item.expected}` });
    }
    const hero = text.match(/^hero:\s*["']?([^"'\n]+)["']?\s*$/m)?.[1]?.trim();
    if (hero && !content.piece[hero]) {
      const item = resolveMedia(id, hero);
      if (!item.still && !item.video) issues.push({ level: 'todo', file, message: `hero "${hero}" not found yet: add ${item.expected}` });
    }
  }
}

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
  if (textTodos.length) {
    console.log(bold(`Descriptions still to write: ${textTodos.length}`) + (showAll ? '' : dim('  (npm run check -- --all to list them)')));
    if (showAll) textTodos.forEach((i) => print(i, '·'));
  }
  if (!errors.length) console.log(green('\n✓ Everything the site needs is in order.') + (mediaTodos.length ? dim(' Missing media shows as placeholders.') : ''));
} else if (!errors.length) {
  console.log(dim(`content ok · ${warnings.length} warnings · ${mediaTodos.length} media still to add (npm run check for details)`));
}
process.exit(errors.length ? 1 : 0);
