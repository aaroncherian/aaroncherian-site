// npm run add — add a piece, a project or a collection by answering a few questions.
// It writes the row into the right spreadsheet, copies your media into media/<project>/ with a tidy name,
// and finishes with a check so you know it all fits.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { checkbox, confirm, input, select } from '@inquirer/prompts';
import { FILES, IMAGE_EXT, MEDIA_DIR, PAGES_DIR, VIDEO_EXT, loadContent, slugify } from '../src/lib/content';
import { DESK_H, placeDesktop } from '../src/lib/sky/place';
import { readSheet, writeSheet, type Row } from './lib/sheet';

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const KINDS = ['photo', 'map', 'illustration', 'poster', 'explainer', 'essay', 'card', 'print', 'render', 'video', 'gif', 'image'];

/** Split what a terminal gives you when you drag files in: quoted paths, or (on Mac/Linux) spaces escaped with \ */
function splitPaths(s: string): string[] {
  const win = process.platform === 'win32';
  s = s.trim().replace(/^&\s+/, ''); // PowerShell sometimes adds "& " in front of a dragged path
  const out: string[] = [];
  let cur = '', q: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === q) q = null; else cur += ch; }
    else if (ch === '"' || ch === "'") q = ch;
    else if (!win && ch === '\\' && i + 1 < s.length) cur += s[++i];
    else if (/\s/.test(ch)) { if (cur) { out.push(cur); cur = ''; } }
    else cur += ch;
  }
  if (cur) out.push(cur);
  return out.map((p) => (p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : path.resolve(p)));
}

async function askId(label: string, taken: Set<string>, from: string) {
  return input({
    message: `${label} id (lowercase, dashes):`,
    default: slugify(from),
    validate: (v) => (!ID_RE.test(v) ? 'Use lowercase letters, numbers and dashes.' : taken.has(v) ? 'That id is already used.' : true),
  });
}

async function addProject(): Promise<string> {
  const content = loadContent();
  const name = await input({ message: 'Project name:', required: true });
  const id = await askId('Project', new Set(Object.keys(content.project)), name);
  const label = await input({ message: 'Name as shown on the sky (use | to break the line, e.g. Small|builds):', default: name });
  const type = await select({
    message: 'What kind of project?',
    choices: [
      { name: 'story — has its own page (content/pages/' + id + '.mdx)', value: 'story' },
      { name: 'gallery — opens as a grid of its pieces on the sky', value: 'gallery' },
      { name: 'plain — opens as a grid; "page to come"', value: 'plain' },
    ],
  });
  const blurb = await input({ message: 'One-line summary (optional):' });
  const years = await input({ message: 'Year(s) (optional):' });

  // find it a place on the desktop sky
  const inputs = content.projects.map((p) => ({ id: p.id, n: p.pieces.length, label: p.label, at: p.sky ? ([p.sky[0], (p.sky[1] / 100) * DESK_H] as [number, number]) : undefined }));
  inputs.push({ id, n: 1, label: label.split('|').join('\n'), at: undefined });
  const at = placeDesktop(inputs)[id];
  const { header, rows } = readSheet(FILES.projects);
  rows.push({ id, name, label, type, years, blurb, sky_x: at[0].toFixed(1), sky_y: ((at[1] / DESK_H) * 100).toFixed(1) });
  writeSheet(FILES.projects, header, rows);
  fs.mkdirSync(path.join(MEDIA_DIR, id), { recursive: true });
  console.log(`\n✓ Added project "${id}" to content/projects.csv, placed at ${at[0].toFixed(1)}, ${((at[1] / DESK_H) * 100).toFixed(1)} on the sky.`);
  console.log(`  Its media goes in media/${id}/.`);
  if (type === 'story') {
    const file = path.join(PAGES_DIR, `${id}.mdx`);
    if (!fs.existsSync(file)) {
      fs.writeFileSync(
        file,
        `---\nkicker: ""\nlede: ${JSON.stringify(blurb || '[One sentence about the project.]')}\nintro: "[A short paragraph.]"\nhero: ${id}/hero\nheroRatio: "16:10"\nlinks: []\n---\n\n<Section id="overview" title="Overview">\n[Write about the project here. Add a section per piece with <Section id="…" pieces="piece-id">…</Section>.]\n</Section>\n`,
      );
      console.log(`  Started its page at content/pages/${id}.mdx.`);
    }
  }
  return id;
}

async function addPiece() {
  let content = loadContent();
  const title = await input({ message: 'Title:', required: true });
  const id = await askId('Piece', new Set(content.allPieces.map((p) => p.id)), title);
  let project = await select({
    message: 'Which project is it part of?',
    choices: [...content.projects.map((p) => ({ name: p.name, value: p.id })), { name: '+ a new project…', value: '__new' }],
    pageSize: 14,
  });
  if (project === '__new') {
    project = await addProject();
    content = loadContent();
  }
  const practices = await checkbox({
    message: 'Practices:',
    choices: [{ name: 'Science', value: 'science' }, { name: 'Engineering', value: 'engineering' }, { name: 'Art', value: 'art' }],
    required: true,
  });
  const collections = content.collections.length
    ? await checkbox({ message: 'Collections (optional):', choices: content.collections.map((c) => ({ name: c.name, value: c.id })) })
    : [];
  const kind = await select({ message: 'What is it?', choices: KINDS.map((k) => ({ name: k, value: k })), default: 'photo', pageSize: 12 });

  // media
  const raw = await input({ message: 'Drag the file(s) in here (several = a set, first is the cover). Leave empty to add later:' });
  const files = splitPaths(raw);
  const names: string[] = [];
  const dir = path.join(MEDIA_DIR, project);
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < files.length; i++) {
    const src = files[i];
    if (!fs.existsSync(src)) {
      console.log(`  ! Can't find ${src}; skipping it.`);
      continue;
    }
    const ext = path.extname(src).slice(1).toLowerCase();
    if (![...IMAGE_EXT, ...VIDEO_EXT].includes(ext)) {
      console.log(`  ! ${path.basename(src)} isn't an image or video the site knows (${[...IMAGE_EXT, ...VIDEO_EXT].join(', ')}); skipping it.`);
      continue;
    }
    const stem = files.length > 1 ? `${id}-${i + 1}` : id;
    // a video and its still image share a name
    const base = VIDEO_EXT.includes(ext) || !names.includes(stem) ? stem : `${stem}-b`;
    const dest = path.join(dir, `${base}.${ext}`);
    fs.copyFileSync(src, dest);
    if (!names.includes(base)) names.push(base);
    console.log(`  copied → media/${project}/${base}.${ext}`);
  }
  let ratio = '';
  if (!names.length || files.every((f) => VIDEO_EXT.includes(path.extname(f).slice(1).toLowerCase()))) {
    ratio = await select({
      message: 'Shape (for the placeholder until the image is in):',
      choices: ['1x1', '3x4', '4x3', '4x5', '16x9', '3x2', '2x3', '7x4'].map((r) => ({ name: r, value: r })),
      default: '4x3',
    });
    if (!names.length) {
      names.push(id);
      console.log(`  Add the file later as media/${project}/${id}.jpg (or .png, .gif, .mp4 …).`);
    }
  }

  const description = await input({ message: 'A line or two about it (optional, shows on its plate):' });
  const inStrip = await confirm({ message: 'Show it in the first-look strip at the top?', default: false });
  let strip = '';
  if (inStrip) {
    const used = Object.fromEntries(content.pieces.filter((p) => p.strip).map((p) => [p.strip, p.title]));
    strip = String(
      await select({
        message: 'Which spot?',
        choices: [1, 2, 3, 4, 5, 6].map((n) => ({ name: `${n}${used[n] ? ` (replaces ${used[n]})` : ''}`, value: n })),
      }),
    );
  }

  const { header, rows } = readSheet(FILES.pieces);
  if (strip) for (const r of rows) if (r.strip === strip) r.strip = '';
  const row: Row = {
    id, title, project,
    practices: practices.join(', '),
    collections: collections.join(', '),
    kind,
    media: names.join('|'),
    ratio,
    strip,
    description,
  };
  // keep each project's pieces together: insert after its last row
  let at = -1;
  rows.forEach((r, i) => { if (r.project === project) at = i; });
  rows.splice(at === -1 ? rows.length : at + 1, 0, row);
  writeSheet(FILES.pieces, header, rows);
  console.log(`\n✓ Added "${title}" to content/pieces.csv (in ${project}).`);
}

async function addCollection() {
  const content = loadContent();
  const name = await input({ message: 'Collection name:', required: true });
  const id = await askId('Collection', new Set(Object.keys(content.collection)), name);
  const description = await input({ message: 'One line about it (optional):' });
  const pick = await checkbox({
    message: 'Which pieces are in it? (space to tick, enter when done)',
    choices: content.pieces.map((p) => ({ name: `${content.project[p.project].name} · ${p.title}`, value: p.id })),
    pageSize: 18,
  });
  const c = readSheet(FILES.collections);
  c.rows.push({ id, name, description });
  writeSheet(FILES.collections, c.header, c.rows);
  const p = readSheet(FILES.pieces);
  for (const r of p.rows) {
    if (!pick.includes(r.id)) continue;
    const list = (r.collections || '').split(/[,;]/).map((s) => s.trim()).filter(Boolean);
    if (!list.includes(id)) list.push(id);
    r.collections = list.join(', ');
  }
  writeSheet(FILES.pieces, p.header, p.rows);
  console.log(`\n✓ Added collection "${id}" with ${pick.length} piece${pick.length === 1 ? '' : 's'}.`);
}

const what = process.argv[2] ?? (await select({
  message: 'What would you like to add?',
  choices: [
    { name: 'A piece (a photo, map, video, drawing… or a set of them)', value: 'piece' },
    { name: 'A project (a system on the sky)', value: 'project' },
    { name: 'A collection (a filter across projects)', value: 'collection' },
  ],
}));
if (what === 'piece') await addPiece();
else if (what === 'project') await addProject();
else if (what === 'collection') await addCollection();
else {
  console.log('Use: npm run add, or npm run add -- piece | project | collection');
  process.exit(1);
}
console.log('');
try {
  execSync('npx tsx scripts/check.ts', { stdio: 'inherit' });
} catch {
  /* check prints its own report */
}
