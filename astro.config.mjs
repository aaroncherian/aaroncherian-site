// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeCircleLoops, makeStills } from './scripts/lib/stills.ts';
import { loadContent } from './src/lib/content.ts';

const site = JSON.parse(fs.readFileSync(new URL('./content/site.json', import.meta.url), 'utf8'));
const isContent = (/** @type {string} */ f) => /[\\/](content|media)[\\/]/.test(f);
// PDFs and videos need images made from them (PDF pages, a video still)
const needsStill = (/** @type {string} */ f) => /[\\/]media[\\/].*\.(pdf|mp4|webm|mov|m4v)$/i.test(f);

/** @returns {import('astro').AstroIntegration} */
function content() {
  let root = process.cwd();
  return {
    name: 'media',
    hooks: {
      // PDF pages and video stills are made (into media-cache/) before the site is built or served
      'astro:config:setup': async ({ config, logger }) => {
        root = fileURLToPath(config.root);
        await makeStills(root, (s) => logger.info(s.trim()));
        await makeCircleLoops(loadContent().circleJobs, (s) => logger.info(s.trim()));
      },
      // during `npm run dev`: reload the browser when the spreadsheets, pages or media change,
      // and make the images for a PDF or video as soon as it's added or replaced
      'astro:server:setup': ({ server, logger }) => {
        server.watcher.add(['content/**/*', 'media/**/*']);
        const reload = () => server.ws.send({ type: 'full-reload' });
        const log = (/** @type {string} */ s) => logger.info(s.trim());
        const changed = async (/** @type {string} */ f) => {
          if (!isContent(f)) return;
          if (needsStill(f)) await makeStills(root, log);
          // a new zoom or focus on a video (or a new video) may need a sharp circle loop
          if (needsStill(f) || /pieces\.csv$/i.test(f)) await makeCircleLoops(loadContent().circleJobs, log);
          reload();
        };
        server.watcher.on('change', changed);
        server.watcher.on('add', changed);
        server.watcher.on('unlink', (f) => isContent(f) && reload());
      },
    },
  };
}

export default defineConfig({
  site: site.url,
  integrations: [mdx(), content()],
  trailingSlash: 'ignore',
});
