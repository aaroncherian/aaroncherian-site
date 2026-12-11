// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderPdfs } from './scripts/lib/pdf.ts';

const site = JSON.parse(fs.readFileSync(new URL('./content/site.json', import.meta.url), 'utf8'));
const isContent = (/** @type {string} */ f) => /[\\/](content|media)[\\/]/.test(f);
const isPdf = (/** @type {string} */ f) => /[\\/]media[\\/].*\.pdf$/i.test(f);

/** @returns {import('astro').AstroIntegration} */
function content() {
  let root = process.cwd();
  return {
    name: 'media',
    hooks: {
      // PDFs in media/ are drawn as images (into media-cache/) before the site is built or served
      'astro:config:setup': async ({ config, logger }) => {
        root = fileURLToPath(config.root);
        await renderPdfs(root, (s) => logger.info(s.trim()));
      },
      // during `npm run dev`: reload the browser when the spreadsheets, pages or media change,
      // and draw a PDF as soon as it's added or replaced
      'astro:server:setup': ({ server, logger }) => {
        server.watcher.add(['content/**/*', 'media/**/*']);
        const reload = () => server.ws.send({ type: 'full-reload' });
        const changed = async (/** @type {string} */ f) => {
          if (!isContent(f)) return;
          if (isPdf(f)) await renderPdfs(root, (s) => logger.info(s.trim()));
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
