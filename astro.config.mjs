// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';
import katex from 'katex';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const site = JSON.parse(fs.readFileSync(new URL('./content/site.json', import.meta.url), 'utf8'));
const isContent = (/** @type {string} */ f) => /[\\/](content|media)[\\/]/.test(f);
// PDFs and videos need images made from them (PDF pages, a video still)
const needsStill = (/** @type {string} */ f) => /[\\/]media[\\/].*\.(pdf|mp4|webm|mov|m4v)$/i.test(f);

/**
 * Makes PDF pages, video stills and loops (scripts/media.ts) in its own Node process, so the
 * heavy tools it uses (ffmpeg, the PDF reader) load normally rather than through Vite.
 * @param {string} root
 * @param {import('astro').AstroIntegrationLogger} logger
 */
function makeMedia(root, logger) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/media.ts'], { cwd: root });
    const lines = (/** @type {Buffer} */ d, /** @type {(s: string) => void} */ out) =>
      String(d).split(/\r?\n/).filter((l) => l.trim()).forEach((l) => out(l.trim()));
    child.stdout.on('data', (d) => lines(d, (s) => logger.info(s)));
    child.stderr.on('data', (d) => lines(d, (s) => logger.warn(s)));
    child.on('error', (e) => { logger.warn(`couldn't make media: ${e.message}`); resolve(undefined); });
    child.on('close', () => resolve(undefined));
  });
}

/** @returns {import('astro').AstroIntegration} */
function content() {
  let root = process.cwd();
  return {
    name: 'media',
    hooks: {
      // PDF pages and video stills are made (into media-cache/) before the site is built or served
      'astro:config:setup': async ({ config, logger }) => {
        root = fileURLToPath(config.root);
        await makeMedia(root, logger);
      },
      // during `npm run dev`: reload the browser when the spreadsheets, pages or media change,
      // and make the images for a PDF or video as soon as it's added or replaced
      'astro:server:setup': ({ server, logger }) => {
        server.watcher.add(['content/**/*', 'media/**/*']);
        const reload = () => server.ws.send({ type: 'full-reload' });
        const changed = async (/** @type {string} */ f) => {
          if (!isContent(f)) return;
          // a new PDF or video, or a new zoom or focus on a video, may need images or loops made
          if (needsStill(f) || /pieces\.csv$/i.test(f)) await makeMedia(root, logger);
          reload();
        };
        server.watcher.on('change', changed);
        server.watcher.on('add', changed);
        server.watcher.on('unlink', (f) => isContent(f) && reload());
      },
    },
  };
}

// Draws the page's math with KaTeX when the site is built, so readers' browsers don't have to
const tex = (/** @type {string} */ value, /** @type {boolean} */ displayMode) => katex.renderToString(value, { displayMode, throwOnError: false, output: 'htmlAndMathml' });
const mathToKatex = {
  name: 'math-to-katex',
  /** @param {any} node @param {any} ctx */
  math(node, ctx) { ctx.replaceNode(node, { raw: tex(node.value, true), mdxExpressions: false }); },
  /** @param {any} node @param {any} ctx */
  inlineMath(node, ctx) { ctx.replaceNode(node, { raw: tex(node.value, false), mdxExpressions: false }); },
};

export default defineConfig({
  site: site.url,
  markdown: {
    // Math in .md and .mdx pages is written between double dollar signs: $$x = PX$$ inside a sentence,
    // or on lines of its own for a displayed equation. A single $ stays a dollar sign ($20 webcams).
    processor: satteri({
      features: { math: { singleDollarTextMath: false } },
      mdastPlugins: [mathToKatex],
    }),
  },
  integrations: [mdx(), content()],
  trailingSlash: 'ignore',
});
