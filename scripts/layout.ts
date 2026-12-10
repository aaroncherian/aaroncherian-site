// npm run layout              — give new projects a place on the sky, and nudge apart any that crowd each other
//                               (projects that aren't crowded stay exactly where they are)
// npm run layout -- --preview — show what would change without saving
// Positions are saved in content/projects.csv (sky_x, sky_y, in % of the sky). The phone layout is always automatic.

import { FILES, loadContent } from '../src/lib/content';
import { skyPositions } from '../src/lib/skydata';
import { DESK_H, desktopOverlaps } from '../src/lib/sky/place';
import { readSheet, writeSheet } from './lib/sheet';

const args = new Set(process.argv.slice(2));
const preview = args.has('--preview');

const content = loadContent();
if (content.issues.some((i) => i.level === 'error')) {
  console.log('Fix the errors from `npm run check` first.');
  process.exit(1);
}
const { inputs, desk, phone } = skyPositions(content, true);
const { header, rows } = readSheet(FILES.projects);
for (const col of ['sky_x', 'sky_y']) if (!header.includes(col)) header.push(col);

let changed = 0;
for (const row of rows) {
  const at = desk[row.id];
  if (!at) continue;
  const x = at[0].toFixed(1), y = ((at[1] / DESK_H) * 100).toFixed(1);
  const had = row.sky_x && row.sky_y;
  if (!had || Math.abs(Number(row.sky_x) - Number(x)) > 0.05 || Math.abs(Number(row.sky_y) - Number(y)) > 0.05) {
    console.log(`  ${row.id.padEnd(20)} ${had ? `${row.sky_x}, ${row.sky_y}` : '(none)'}  →  ${x}, ${y}`);
    row.sky_x = x;
    row.sky_y = y;
    changed++;
  }
}
const crowded = desktopOverlaps(inputs, desk);
if (!changed) console.log('Nothing to change: every project already has a place on the sky.');
if (crowded.length) {
  console.log(`\nStill close together: ${crowded.map((o) => `${o.a} & ${o.b}`).join(', ')}. There may not be room; try shorter labels or fewer projects.`);
}
console.log(`\nPhone sky: ${content.projects.length} projects stacked in projects.csv order, ${phone.height} units tall.`);
if (changed && !preview) {
  writeSheet(FILES.projects, header, rows);
  console.log(`Saved ${changed} position${changed > 1 ? 's' : ''} to content/projects.csv.`);
} else if (changed) console.log('(preview only, nothing saved)');
