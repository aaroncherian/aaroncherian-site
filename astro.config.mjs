// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import fs from 'node:fs';

const site = JSON.parse(fs.readFileSync(new URL('./content/site.json', import.meta.url), 'utf8'));

export default defineConfig({
  site: site.url,
  integrations: [mdx()],
  trailingSlash: 'ignore',
  vite: {
    // the spreadsheets and pages live in content/ and media/ at the top of the project;
    // reload the browser when they change during `npm run dev`
    plugins: [
      {
        name: 'watch-content',
        configureServer(server) {
          server.watcher.add(['content/**/*', 'media/**/*']);
          const reload = (/** @type {string} */ f) => {
            if (/[\\/](content|media)[\\/]/.test(f)) server.ws.send({ type: 'full-reload' });
          };
          server.watcher.on('change', reload);
          server.watcher.on('add', reload);
          server.watcher.on('unlink', reload);
        },
      },
    ],
  },
});
